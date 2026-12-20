// Which keys leave the element: text editing in the searchbox stays inside, so host shortcut
// handlers that check event.target (retargeted to the host) do not act on typing

const OPTIONS = `<option value="x">X</option><option value="y">Y</option>`

// Whether a keydown from the searchbox reaches the document
async function escapes(container, init) {
    const element = create({ html: OPTIONS })
    container.append(element)
    await settle()
    let reached = false
    const handleKeydown = () => reached = true
    document.addEventListener("keydown", handleKeydown)
    const searchbox = element.getElement("searchbox")
    searchbox.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, composed: true, ...init }))
    document.removeEventListener("keydown", handleKeydown)
    return reached
}

// MARK: stays inside
test("a character typed in the searchbox stays inside", async container => {
    same("escapes", await escapes(container, { key: "a" }), false)
})

test("a shifted character typed in the searchbox stays inside", async container => {
    same("escapes", await escapes(container, { key: "A", shiftKey: true }), false)
})

test("Backspace and Delete in the searchbox stay inside", async container => {
    same("Backspace escapes", await escapes(container, { key: "Backspace" }), false)
    same("Delete escapes", await escapes(container, { key: "Delete" }), false)
})

test("an AltGr character in the searchbox stays inside", async container => {
    const init = { key: "@", ctrlKey: true, altKey: true, modifierAltGraph: true }
    same("escapes", await escapes(container, init), false)
})

test("an Option character in the searchbox stays inside", async container => {
    same("escapes", await escapes(container, { key: "ø", altKey: true }), false)
})

test("a key during IME composition in the searchbox stays inside", async container => {
    same("escapes", await escapes(container, { key: "Process", isComposing: true }), false)
})

// MARK: leaves
test("a Ctrl or Cmd shortcut in the searchbox reaches the host", async container => {
    same("Ctrl+s escapes", await escapes(container, { key: "s", ctrlKey: true }), true)
    same("Cmd+s escapes", await escapes(container, { key: "s", metaKey: true }), true)
})

test("an arrow key in the closed searchbox reaches the host", async container => {
    same("escapes", await escapes(container, { key: "ArrowDown" }), true)
})
