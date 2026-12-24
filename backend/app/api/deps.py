"""Shared request dependencies: which workspace is calling, and in which language."""

from __future__ import annotations

import hashlib
import re
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.i18n import Lang
from app.models import HouseholdProfile, TariffSettings, User
from app.services.overview import HomeState

Db = Annotated[Session, Depends(get_db)]
WORKSPACE_PATTERN = re.compile(r"[A-Za-z0-9_-]{16,64}")
LOCAL_WORKSPACE = "local-development-workspace"


def create_user(db: Session, workspace_hash: str) -> User:
    user = User(workspace_hash=workspace_hash, profile=HouseholdProfile(), tariff=TariffSettings())
    db.add(user)
    db.commit()
    return user


def current_user(
    db: Db,
    x_workspace_id: Annotated[
        str | None,
        Header(description="Random private id made by the browser. Leave empty to use the local workspace."),
    ] = None,
) -> User:
    workspace = x_workspace_id or LOCAL_WORKSPACE
    if not WORKSPACE_PATTERN.fullmatch(workspace):
        raise HTTPException(400, "The workspace id is not valid.")
    digest = hashlib.sha256(workspace.encode()).hexdigest()
    query = select(User).where(User.workspace_hash == digest)
    user = db.scalar(query)
    if user is None:
        try:
            user = create_user(db, digest)
        except IntegrityError:  # two first requests arrived together
            db.rollback()
            user = db.scalar(query)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def home_state(user: CurrentUser) -> HomeState:
    return HomeState(user)


State = Annotated[HomeState, Depends(home_state)]


def language(lang: Annotated[Lang, Query(description="en = English, ur = Roman Urdu")] = "en") -> Lang:
    return lang


Language = Annotated[Lang, Depends(language)]


def owned(items, item_id: int, label: str):
    """Find a record inside the caller's own list, so nobody can reach another workspace."""
    found = next((item for item in items if item.id == item_id), None)
    if found is None:
        raise HTTPException(404, f"{label} not found.")
    return found
