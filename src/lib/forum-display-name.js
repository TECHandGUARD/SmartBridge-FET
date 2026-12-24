// Account display names are visible; legacy email-shaped names must never be rendered as names.
export function forumDisplayName(value) {
  if(typeof value!=='string')return '';
  const name=value.trim();
  return name.length>0&&name.length<=120&&!/[@\r\n]|https?:\/\/|\b(?:\+?\d[\s().-]*){7,}\b/i.test(name)?name:'';
}
