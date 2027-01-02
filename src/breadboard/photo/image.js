// A picture whose pixels can be read.
// crossOrigin: in a closed frame the page counts as a stranger to its own files, and a
// stranger's picture can be shown but not read.
export async function imageFrom(url) {
  const image = new Image(); if (!url.startsWith('blob:')) image.crossOrigin = 'anonymous'
  image.src = url; await image.decode(); return image
}
