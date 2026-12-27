/** The version of a build made now, in Israel time wherever it is built: 026.12.27.23.28 */
export function versionNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(now).map((p) => [p.type, p.value]),
  )
  return [parts.year.slice(-3), parts.month, parts.day, parts.hour, parts.minute].join('.')
}
