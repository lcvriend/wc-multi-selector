// Connecting, moving and removing the element; where its data comes from

const TREE = [{ label: "A", value: "a" }, { label: "B", value: "b" }, { label: "C", value: "c" }]
const OPTIONS = `<option value="x">X</option><option value="y">Y</option>`

const option = value => Object.assign(document.createElement("option"), { value, textContent: value })
const firstCheckbox = element => element.shadowRoot.querySelector(`[data-role="option"] [type="checkbox"]`)

// Delays every fetch, so a test can act while a load runs
async function withSlowFetch(ms, fn) {
    const { fetch } = window
    window.fetch = async (...args) => {
        await sleep(ms)
        return fetch(...args)
    }
    try {
        await fn()
    } finally {
        window.fetch = fetch
    }
}

// MARK: listeners
test("a click fires one change event, also after moves", async container => {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    await reattach(element, 2)
    let changes = 0
    element.addEventListener("change", () => changes++)
    firstCheckbox(element).click()
    same("change events", changes, 1)
})

test("an arrow key is handled once after a move", async container => {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    await reattach(element)
    element.getElement("dropdown").showPopover()
    await settle()
    let steps = 0
    const step = element.navigationHandler.handleUpDownArrow.bind(element.navigationHandler)
    element.navigationHandler.handleUpDownArrow = event => {
        steps++
        return step(event)
    }
    const checkbox = firstCheckbox(element)
    checkbox.focus()
    checkbox.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, composed: true }))
    same("steps", steps, 1)
})

test("a change of the children loads once, also after moves; not after removal", async container => {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    await reattach(element, 2)
    let loads = 0
    const getData = element.dataHandler.getData.bind(element.dataHandler)
    element.dataHandler.getData = () => {
        loads++
        return getData()
    }
    element.append(option("z"))
    await element.loaded()
    same("loads", loads, 1)
    same("options", optionValues(element), ["x", "y", "z"])
    element.remove()
    element.append(option("w"))
    await settle()
    same("loads after removal", loads, 1)
})

test("removal leaves no listeners on document, window or the media query", async container => {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    same("while connected", globalListenersOf(element).sort(), ["document:keydown", "document:keyup", "media:change"])
    await reattach(element, 2)
    same("after two moves", globalListenersOf(element).sort(), ["document:keydown", "document:keyup", "media:change"])
    element.remove()
    same("after removal", globalListenersOf(element), [])
})

test("removal during the first load leaves no listeners", async container => {
    const element = create()
    container.append(element)
    element.remove()
    await element.loaded()
    await settle()
    same("after removal", globalListenersOf(element), [])
})

// MARK: data
test("data set before the first connect is kept", async container => {
    const element = create()
    element.data = TREE
    container.append(element)
    await settle()
    same("options", optionValues(element), ["a", "b", "c"])
})

test("a move keeps the data and the selection", async container => {
    const element = create()
    container.append(element)
    await settle()
    element.data = TREE
    element.selectedValues = ["a", "c"]
    await reattach(element)
    same("options", optionValues(element), ["a", "b", "c"])
    same("selection", element.selectedValues, ["a", "c"])
})

test("children load on connect and on change; data set afterwards survives a move", async container => {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    same("children", optionValues(element), ["x", "y"])
    element.append(option("z"))
    await element.loaded()
    same("children changed", optionValues(element), ["x", "y", "z"])
    element.data = TREE
    await reattach(element)
    same("data after a move", optionValues(element), ["a", "b", "c"])
})

test("src loads before the first connect and when it changes; removing it keeps the data", async container => {
    const element = create({ attributes: { src: jsonUrl(TREE) } })
    container.append(element)
    await element.loaded()
    same("src before connect", optionValues(element), ["a", "b", "c"])
    element.setAttribute("src", jsonUrl([{ value: "p" }, { value: "q" }]))
    await element.loaded()
    same("src changed", optionValues(element), ["p", "q"])
    element.removeAttribute("src")
    await settle()
    same("src removed", optionValues(element), ["p", "q"])
})

test("data set while src loads wins", async container => {
    await withSlowFetch(100, async () => {
        const element = create()
        container.append(element)
        await settle()
        element.setAttribute("src", jsonUrl([{ value: "late" }]))
        element.data = TREE
        await element.loaded()
        same("options", optionValues(element), ["a", "b", "c"])
    })
})

test("the last src set before the first connect wins; connect waits for it", async container => {
    await withSlowFetch(50, async () => {
        const element = create({ attributes: { src: jsonUrl([{ value: "first" }]), disabled: "" } })
        container.append(element)
        await sleep(10)
        element.setAttribute("src", jsonUrl([{ value: "second" }]))
        await element.loaded()
        await settle()
        same("options", optionValues(element), ["second"])
        same("disabled applied", element.getElement("trigger")?.disabled, true)
    })
})

test("no source: empty", async container => {
    const element = create()
    container.append(element)
    await element.loaded()
    same("options", optionValues(element), [])
    check("data-empty", element.hasAttribute("data-empty"))
})

// MARK: popovers
test("removal while open closes the dropdown's state", async container => {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    element.getElement("dropdown").showPopover()
    await settle()
    check("open", element.hasAttribute("open"))
    let closes = 0
    const onClose = element.onClose.bind(element)
    element.onClose = () => {
        closes++
        onClose()
    }
    element.remove()
    same("onClose ran", closes, 1)
    check("open attribute removed", !element.hasAttribute("open"))
    same("listeners left", globalListenersOf(element), [])
    container.append(element)
    await settle()
    check("closed after reattach", !element.hasAttribute("open") && !element.getElement("dropdown").matches(":popover-open"))
})

test("a tooltip whose delay runs out after removal does not throw", async container => {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    element.selectedValues = ["x"]
    const bar = element.shadowRoot.querySelector(".trigger-bar")
    bar.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, composed: true, relatedTarget: document.body }))
    element.remove()
    await sleep(element.tooltipHandler._delay + 100)
    // an uncaught error fails the test as well (harness)
    check("tooltip not shown", !element.tooltipHandler.isOpen)
})
