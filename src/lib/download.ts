/** Read and parse a local JSON file up to 5 MB. */
export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > 5_000_000) throw new Error('That file is too big to be a plan or backup.')
  try {
    return JSON.parse(await file.text())
  } catch {
    throw new Error('That file isn’t valid JSON.')
  }
}

/** Trigger a local browser download of a formatted JSON object. */
export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
