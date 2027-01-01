export const opening = '2027-01-11T07:00:00+07:00';
export const opensAt = Date.parse(opening);

export function locked(res, now = Date.now()) {
 if (now >= opensAt) return false;
 res.writeHead(423, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'});
 res.end(JSON.stringify({error:'Campus Hunt belum dibuka.', now, opensAt}));
 return true;
}
