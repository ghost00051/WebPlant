// Include the release in the path because the hosting caches PNGs for six months.
export function socialImagePath(path) {
    return '/og/20261226-' + (path.slice(1).replaceAll('/', '-') || 'home') + '.png'
}
