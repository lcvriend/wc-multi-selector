// Runs the test pages in headless Chrome over the DevTools protocol, without dependencies (Node 22 or later).
// node test/run.mjs [page.html ...]   — default: every test/*.html
// Chrome: the CHROME environment variable, or the first of a few usual names on the PATH.
import { spawn, execFileSync } from "node:child_process"
import { readdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const pages = process.argv.length > 2
    ? process.argv.slice(2).map(page => resolve(page))
    : readdirSync(here).filter(name => name.endsWith(".html")).map(name => join(here, name))
const timeout = 60000

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function findChrome() {
    if (process.env.CHROME) return process.env.CHROME
    const names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"]
    const which = process.platform === "win32" ? "where" : "which"
    for (const name of names) {
        try {
            return execFileSync(which, [name], { stdio: ["ignore", "pipe", "ignore"] }).toString().split(/\r?\n/)[0]
        } catch {}
    }
    if (process.platform === "darwin") return "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    throw new Error("Chrome not found: set the CHROME environment variable")
}

async function openChrome() {
    const port = 9300 + Math.floor(Math.random() * 500)
    const chrome = spawn(findChrome(), [
        "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
        `--remote-debugging-port=${port}`, "about:blank",
    ], { stdio: "ignore" })
    let target
    for (let i = 0; i < 100 && !target; i++) {
        await sleep(100)
        try {
            const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
            target = targets.find(t => t.type === "page")
        } catch {}
    }
    if (!target) throw new Error("Chrome did not start")

    const socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise(resolve => socket.onopen = resolve)
    let id = 0
    const pending = new Map()
    socket.onmessage = event => {
        const message = JSON.parse(event.data)
        pending.get(message.id)?.(message)
        pending.delete(message.id)
    }
    const send = (method, params = {}) => new Promise(resolve => {
        pending.set(++id, resolve)
        socket.send(JSON.stringify({ id, method, params }))
    })
    await send("Runtime.enable")
    // a headless page has no system focus; without this, focus() fires no focus events
    await send("Emulation.setFocusEmulationEnabled", { enabled: true })
    const close = () => {
        socket.close()
        chrome.kill()
    }
    return { send, close }
}

async function runPage({ send }, page) {
    await send("Page.navigate", { url: pathToFileURL(page).href })
    const start = Date.now()
    while (Date.now() - start < timeout) {
        await sleep(250)
        const { result } = await send("Runtime.evaluate", {
            expression: `document.getElementById("result")?.textContent ?? null`,
            returnByValue: true,
        })
        if (result?.result?.value != null) return result.result.value
    }
    return `FAIL ${page}: no result within ${timeout / 1000} s`
}

const chrome = await openChrome()
let failed = false
try {
    for (const page of pages) {
        const output = await runPage(chrome, page)
        console.log(`# ${page}\n${output}\n`)
        if (/^FAIL/m.test(output)) failed = true
    }
} finally {
    chrome.close()
}
process.exit(failed ? 1 : 0)
