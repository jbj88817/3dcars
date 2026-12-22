/** Where everything in the sky is. Shared by the sky shader, the light and the scenery. */
import * as THREE from 'three';
const rad = (d: number) => (d * Math.PI) / 180;
/** Heading (0 = -Z, 90 = +X) and elevation in degrees → direction. */
export const dirOf = (heading: number, el: number) => new THREE.Vector3(Math.sin(rad(heading)) * Math.cos(rad(el)), Math.sin(rad(el)), -Math.cos(rad(heading)) * Math.cos(rad(el)));
/** The star: dead ahead on the run to the sails. */
export const SUN = dirOf(87, 12.5);
/** The giant: centre direction and apparent radius. */
export const PLANET = dirOf(-13, -7);
export const PLANET_R = rad(37);
/** Ring plane normal: the plane goes through the planet's centre and is rolled so the rings climb in the west. */
export const RING_N = (() => { const n = new THREE.Vector3(0, 1, 0).applyAxisAngle(PLANET, rad(15)); return n.normalize(); })();
/** Dust lit by the star: light per cosine of the angle to it. The sky adds all of it, scenery fades into it with distance. */
export const HAZE = '#define HAZE(s) (vec3(1.0, 0.36, 0.10) * (0.125 * pow(s, 8.0) + 0.006 * s) + vec3(1.0, 0.56, 0.22) * 0.42 * pow(s, 30.0))\n';
