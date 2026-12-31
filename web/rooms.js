// The rooms of a home. Everyone has their own: each room has a name and one of six pictures. The program and the screen both use this file.
export const LOOKS = {
  living: ['Σαλόνι', 'Living room'],
  bedroom: ['Υπνοδωμάτιο', 'Bedroom'],
  kids: ['Παιδικό', 'Kids’ room'],
  office: ['Γραφείο', 'Office'],
  kitchen: ['Κουζίνα', 'Kitchen'],
  hall: ['Είσοδος', 'Hallway'],
};
export const MOST = 12;
export const firstRooms = () => Object.keys(LOOKS).map(id => ({ id, look: id, name: '' }));

// Whatever comes from a form or a backup file becomes a proper list, or null when nothing of it can be used.
export function cleanRooms(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const r of list) {
    if (!r || typeof r !== 'object' || out.length >= MOST) continue;
    let id = String(r.id || ''); if (!/^[a-z][a-z0-9-]{0,11}$/.test(id) || out.some(x => x.id === id)) { let n = 1; do id = 'r-' + n++; while (list.some(x => x?.id === id) || out.some(x => x.id === id)); }
    const look = Object.hasOwn(LOOKS, r.look) ? r.look : Object.hasOwn(LOOKS, id) ? id : 'living', name = (typeof r.name === 'string' ? r.name : '').trim().slice(0, 24);
    out.push({ id, look, name: LOOKS[look].includes(name) && id === look ? '' : name });
  }
  return out.length ? out : null;
}
// A room as the screen shows it: its name in both languages.
export const shown = rooms => rooms.map(r => ({ id: r.id, look: r.look, name: r.name ? [r.name, r.name] : [...LOOKS[r.look]] }));
// Where a device belongs when its room is not there any more: a room that looks the same, then the hallway, then the last one.
export const placeOf = (id, rooms) => (rooms.find(r => r.id === id) || rooms.find(r => r.look === id) || rooms.find(r => r.look === 'hall') || rooms.at(-1)).id;
