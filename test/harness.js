// A small test harness without dependencies. Tests run in order; each gets a fresh container.
// The results go to <pre id="result"> (read by run.mjs) and the console; a line per check.
// A classic script (globals), like the component: module scripts do not load from file://

const tests = []

function test(name, fn) {
    tests.push({ name, fn })
}

const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()))
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// Two animation frames and a task: rendering and pending microtasks have run
async function settle() {
    await frame()
    await frame()
    await sleep(0)
}

// A multi-selector in the current test's container
function create({ html = "", attributes = {} } = {}) {
    const element = document.createElement("multi-selector")
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
    element.innerHTML = html
    return element
}

async function reattach(element, times = 1) {
    const parent = element.parentNode
    for (let i = 0; i < times; i++) {
        element.remove()
        parent.append(element)
        await settle()
    }
}

// A JSON source for src, as a blob URL: works from file:// too
const jsonUrl = data => URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }))

// Values of the options in the data, depth first
const optionValues = element => {
    const walk = nodes => nodes.flatMap(node => node.children?.length ? walk(node.children) : [node.value])
    return walk(element.data ?? [])
}

let current = null

function check(name, ok, info) {
    current.checks.push({ name, ok: Boolean(ok), info })
}

function same(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected)
    check(name, ok, ok ? undefined : { actual, expected })
}

async function run() {
    const lines = []
    const errors = []
    const handleError = event => errors.push(event.message ?? String(event.reason))
    window.addEventListener("error", handleError)
    window.addEventListener("unhandledrejection", handleError)

    for (const { name, fn } of tests) {
        const container = document.createElement("div")
        document.body.append(container)
        current = { checks: [], container }
        errors.length = 0
        try {
            await fn(container)
            await settle()
        } catch (error) {
            current.checks.push({ name: "threw", ok: false, info: error.stack })
        }
        if (errors.length) current.checks.push({ name: "no uncaught errors", ok: false, info: [...errors] })
        for (const { name: checkName, ok, info } of current.checks) {
            lines.push(`${ok ? "PASS" : "FAIL"} ${name}: ${checkName}${info === undefined ? "" : " " + JSON.stringify(info)}`)
        }
        container.remove()
    }

    const failed = lines.filter(line => line.startsWith("FAIL")).length
    lines.push(`${lines.length - failed} passed, ${failed} failed`)
    console.log(lines.join("\n"))
    const result = document.createElement("pre")
    result.id = "result"
    result.textContent = lines.join("\n")
    document.body.append(result)
}
