/**
 * The kit's version, as CHANGELOG.md and package.json give it. The kit is copied, not installed (it is not on npm), so
 * this is how an adapter's author says which kit their copy is: `KIT_VERSION`, or the first heading of CHANGELOG.md.
 *
 * Until 1.0.0: a new minor version (0.x.0) may change what an adapter imports, and CHANGELOG.md says how to follow;
 * a patch version (0.x.y) never does. A contract has its own version (stay/1, order/1) and does not follow the kit's.
 */
export const KIT_VERSION = "0.3.1";
