// A source page is a public external reference. Never fetch it from the server.
export function sourcePageHost(value: string | null | undefined) {
  if (
    !value ||
    value.length > 2048 ||
    !/^https:\/\/[^/\\?#\s]+/i.test(value) ||
    /[\s\\]/.test(value)
  )
    return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.'))
      return null;
    if (/\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(url.pathname)) return null;
    return url.hostname;
  } catch {
    return null;
  }
}

// Preserve the import evidence in storage, while keeping its two long URLs
// out of the description on the detail page.
export function catalogDescription(description: string) {
  const lines = description.split(/\r?\n/);
  if (lines.length !== 3 || !sourcePageHost(lines[1])) return description;
  try {
    const image = new URL(lines[2]);
    if (
      image.protocol === 'https:' &&
      !image.username &&
      !image.password &&
      /\.(?:avif|gif|jpe?g|png|webp)$/i.test(image.pathname)
    )
      return lines[0];
  } catch {
    return description;
  }
  return description;
}
