import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { buttonClass, Empty } from '../components/ui'
import { useApp } from '../context/AppContext'

export default function NotFound() {
  const { t } = useApp()
  return <Empty icon={Compass} title={t.common.notFound} note="" action={<Link to="/" className={buttonClass()}>{t.common.goHome}</Link>} />
}
