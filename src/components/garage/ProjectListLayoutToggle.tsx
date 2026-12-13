import { useEffect, useState } from 'react'

export type ProjectListLayout = 'category' | 'list'

const STORAGE_KEY = 'garage-project-list-layout'

export function parseProjectListLayout(value: unknown): ProjectListLayout {
  return value === 'list' ? 'list' : 'category'
}

export function useProjectListLayout() {
  const [layout, setLayout] = useState<ProjectListLayout>('category')

  useEffect(() => {
    setLayout(parseProjectListLayout(window.localStorage.getItem(STORAGE_KEY)))
  }, [])

  function update(next: ProjectListLayout) {
    setLayout(next)
    window.localStorage.setItem(STORAGE_KEY, next)
  }

  return [layout, update] as const
}

export default function ProjectListLayoutToggle({
  value,
  onChange,
}: {
  value: ProjectListLayout
  onChange: (value: ProjectListLayout) => void
}) {
  return (
    <div className="segmented" role="group" aria-label="Group project items">
      <button type="button" aria-pressed={value === 'category'} onClick={() => onChange('category')}>
        By area
      </button>
      <button type="button" aria-pressed={value === 'list'} onClick={() => onChange('list')}>
        List
      </button>
    </div>
  )
}
