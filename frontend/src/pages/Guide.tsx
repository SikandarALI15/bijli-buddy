import { GuideExtras, GuideSteps } from '../components/GuideSteps'
import { Card, PageHeader } from '../components/ui'
import { useApp } from '../context/AppContext'

export default function Guide() {
  const { t } = useApp()
  return (
    <div className="max-w-3xl">
      <PageHeader title={t.guide.title} intro={t.guide.intro} />
      <GuideSteps />
      <div className="mt-4 space-y-4">
        <Card title={t.guide.routineTitle}>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">{t.guide.routine.map((line) => <li key={line}>{line}</li>)}</ul>
        </Card>
        <Card title={t.guide.extrasTitle}><GuideExtras /></Card>
      </div>
    </div>
  )
}
