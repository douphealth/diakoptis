// A day of the family ends at five in the morning: whoever is still awake at midnight does not get a new allowance.
export const TURN = 5 * 36e5;
const pad = n => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => { const d = new Date(+t - TURN); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const weekday = (t = Date.now()) => new Date(+t - TURN).getDay();
