const { requireThat, ApiError } = require('../shared/errors')
function videoId(raw) {
  let url
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw)
  } catch {
    throw new ApiError(400, 'رابط يوتيوب غير صالح')
  }
  const host = url.hostname.replace(/^(www|m)\./, '')
  const [, path, tail] = url.pathname.split('/')
  let id
  if (host === 'youtu.be') id = path
  if (host === 'youtube.com') {
    if (path === 'watch') id = url.searchParams.get('v')
    if (['shorts', 'embed', 'v', 'live'].includes(path)) id = tail
  }
  requireThat(
    typeof id === 'string' && /^[\w-]{11}$/.test(id) && !url.username && !url.password,
    400,
    'رابط يوتيوب غير صالح',
  )
  return id
}
function youtube(key, request = fetch) {
  return async function metadata(id) {
    const url = new URL('https://www.googleapis.com/youtube/v3/videos')
    url.search = new URLSearchParams({ id, part: 'snippet' })
    let result
    try {
      const response = await request(url, {
        headers: { 'X-Goog-Api-Key': key },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw Error('Upstream failure')
      result = await response.json()
    } catch (err) {
      throw new ApiError(err.name === 'TimeoutError' ? 504 : 502, 'تعذر جلب بيانات الفيديو')
    }
    requireThat(Array.isArray(result?.items), 502, 'تعذر جلب بيانات الفيديو')
    requireThat(result.items.length, 404, 'الفيديو غير موجود')
    const snippet = result.items[0]?.snippet
    const img = snippet?.thumbnails?.high?.url || snippet?.thumbnails?.default?.url
    requireThat(snippet?.title && img, 502, 'تعذر جلب بيانات الفيديو')
    return { title: snippet.title, img, description: snippet.description || '' }
  }
}
module.exports = { videoId, youtube }
