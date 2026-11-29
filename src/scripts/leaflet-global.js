// leaflet.markercluster 1.x is a UMD plugin that attaches itself to a global `L`.
// Import this module before 'leaflet.markercluster' so the global exists first.
import L from 'leaflet';

window.L = L;

export default L;
