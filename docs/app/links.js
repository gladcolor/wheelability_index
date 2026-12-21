// Links that open a place or a trip in Google Maps. Nothing is sent until the person clicks.
const ll=p=>p[1].toFixed(6)+','+p[0].toFixed(6),a=(u,t)=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`;
export const gmap=p=>'https://www.google.com/maps/search/?api=1&query='+ll(p);
export const gpano=p=>'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+ll(p);
export const gdir=(p,q)=>`https://www.google.com/maps/dir/?api=1&origin=${ll(p)}&destination=${ll(q)}&travelmode=walking`;
export const glinks=(p,t='Google Maps')=>`<p class="glinks">${a(gmap(p),t)}${a(gpano(p),'Street View')}</p>`;
// Street View of the place clicked, in Google's own player. It loads only after a click on the map.
export const gsv=(p,h=0)=>`<iframe class="sv" title="Google Street View near this point" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?layer=c&cbll=${ll(p)}&cbp=12,${Math.round(h)},0,0,6&output=svembed"></iframe>`;
