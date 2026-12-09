// Records the listeners on document, window and media queries that are still registered, so a test
// can check that an element leaves none behind. Loaded before the component.
const registered = new Map()     // "document:keydown" → Set of listeners

{
    const { addEventListener, removeEventListener } = EventTarget.prototype
    const keyOf = (target, type) => {
        if (target === document) return `document:${type}`
        if (target === window) return `window:${type}`
        if (target instanceof MediaQueryList) return `media:${type}`
        return null
    }
    EventTarget.prototype.addEventListener = function (type, listener, options) {
        const key = keyOf(this, type)
        if (key) registered.set(key, (registered.get(key) ?? new Set()).add(listener))
        return addEventListener.call(this, type, listener, options)
    }
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
        registered.get(keyOf(this, type))?.delete(listener)
        return removeEventListener.call(this, type, listener, options)
    }
}

// Keys of the global listeners that belong to the element or its handlers
function globalListenersOf(element) {
    const owners = [element, ...Object.values(element).filter(value => value?.ms === element)]
    const own = new Set(owners.flatMap(owner => Object.values(owner).filter(value => typeof value === "function")))
    return [...registered].flatMap(([key, listeners]) => [...listeners].filter(listener => own.has(listener)).map(() => key))
}
