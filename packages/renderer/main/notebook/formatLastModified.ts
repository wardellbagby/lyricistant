/**
 * Formats when lyrics were last modified for the notebook list. Today's lyrics
 * show their time; everything else shows its date.
 *
 * @param lastModified Milliseconds since the epoch.
 * @param now The current time, in milliseconds since the epoch.
 * @param locale The locale to format with. Defaults to the user's locale.
 */
export const formatLastModified = (
  lastModified: number,
  now: number = Date.now(),
  locale?: string,
): string => {
  const date = new Date(lastModified);
  const today = new Date(now);
  const isToday =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();

  const options: Intl.DateTimeFormatOptions = isToday
    ? { hour: 'numeric', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' };

  return new Intl.DateTimeFormat(locale, options).format(date);
};
