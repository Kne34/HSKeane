async function loadFace(family: string, file: string): Promise<void> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${file}`);
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return;
    const face = new FontFace(family, await response.arrayBuffer());
    document.fonts.add(await face.load());
  } catch {
    document.documentElement.dataset.hanziFont = 'system';
  }
}

export async function loadHanziFonts(): Promise<void> {
  await Promise.all([loadFace('HSKeane Kai', 'data/hanzi.woff2'), loadFace('HSKeane Kai Starter', 'starter/hanzi.woff2')]);
}
