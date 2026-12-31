/** Minimal synthetic DOM double supporting `mountMap()` interaction tests without external deps. */
export class FakeClassList {
  private readonly items = new Set<string>()

  constructor(private readonly sync: (value: string) => void) {}

  setFromString(value: string): void {
    this.items.clear()
    for (const part of value.split(/\s+/).filter(Boolean)) this.items.add(part)
  }

  add(...names: string[]): void {
    for (const name of names) if (name) this.items.add(name)
    this.sync([...this.items].join(" "))
  }

  remove(...names: string[]): void {
    for (const name of names) this.items.delete(name)
    this.sync([...this.items].join(" "))
  }

  toggle(name: string, force?: boolean): boolean {
    const next = force === undefined ? !this.items.has(name) : force
    if (next) this.items.add(name)
    else this.items.delete(name)
    this.sync([...this.items].join(" "))
    return next
  }

  contains(name: string): boolean {
    return this.items.has(name)
  }
}

function matchesSelector(el: FakeElement, selector: string): boolean {
  if (selector.startsWith(".")) return el.classList.contains(selector.slice(1))
  const attrMatch = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector)
  if (attrMatch) {
    const val = el.getAttribute(attrMatch[1]!)
    return attrMatch[2] === undefined ? val !== null : val === attrMatch[2]
  }
  return el.tagName === selector.toUpperCase()
}

export class FakeElement {
  readonly tagName: string
  readonly ownerDocument: FakeDocument
  readonly children: FakeElement[] = []
  readonly attributes = new Map<string, string>()
  readonly dataset: Record<string, string> = {}
  readonly style: {
    setProperty: (k: string, v: string) => void
    left: string
    top: string
    width: string
    height: string
    transform: string
  }
  readonly classList: FakeClassList
  parentNode: FakeElement | null = null
  hidden = false
  disabled = false
  open = false
  value = ""
  scrollTop = 0
  offsetWidth = 400
  offsetHeight = 300
  clientWidth = 400
  clientHeight = 300
  clientLeft = 0
  clientTop = 0
  private _text = ""
  private readonly listeners = new Map<string, Array<(event: unknown) => void>>()

  constructor(doc: FakeDocument, tagName: string) {
    this.ownerDocument = doc
    this.tagName = tagName.toUpperCase()
    this.classList = new FakeClassList((value) => {
      this.attributes.set("class", value)
    })
    this.style = {
      setProperty: () => undefined,
      left: "",
      top: "",
      width: "",
      height: "",
      transform: "",
    }
  }

  get className(): string {
    return this.attributes.get("class") ?? ""
  }

  set className(value: string) {
    this.attributes.set("class", value)
    this.classList.setFromString(value)
  }

  get textContent(): string {
    if (this.children.length === 0) return this._text
    return this._text + this.children.map((child) => child.textContent).join("")
  }

  set textContent(value: string) {
    this._text = value
    this.children.length = 0
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value)
    if (name === "class") this.classList.setFromString(value)
    if (name.startsWith("data-")) {
      const camel = name
        .slice(5)
        .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
      this.dataset[camel] = value
    }
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }

  append(...nodes: Array<FakeElement | string>): void {
    for (const node of nodes) {
      if (typeof node === "string") {
        this._text += node
      } else {
        node.parentNode = this
        this.children.push(node)
      }
    }
  }

  replaceChildren(...nodes: Array<FakeElement | string>): void {
    this._text = ""
    for (const child of this.children) child.parentNode = null
    this.children.length = 0
    this.append(...nodes)
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    const list = this.listeners.get(type)
    if (!list) return
    const idx = list.indexOf(listener)
    if (idx >= 0) list.splice(idx, 1)
  }

  dispatchEvent(event: { type: string; key?: string; defaultPrevented?: boolean }): void {
    for (const listener of this.listeners.get(event.type) ?? []) listener(event)
  }

  click(): void {
    this.dispatchEvent({ type: "click" })
  }

  focus(): void {
    this.ownerDocument.activeElement = this
  }

  contains(target: FakeElement | null): boolean {
    let cur = target
    while (cur !== null) {
      if (cur === this) return true
      cur = cur.parentNode
    }
    return false
  }

  getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
    return { left: 0, top: 0, width: 400, height: 300 }
  }

  querySelectorAll(selector: string): FakeElement[] {
    const matches: FakeElement[] = []
    const walk = (node: FakeElement): void => {
      for (const child of node.children) {
        if (matchesSelector(child, selector)) matches.push(child)
        walk(child)
      }
    }
    walk(this)
    return matches
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null
  }

  closest(selector: string): FakeElement | null {
    let cur: FakeElement | null = this
    while (cur !== null) {
      if (selector === "a[href]" ? cur.tagName === "A" && cur.getAttribute("href") !== null : matchesSelector(cur, selector)) {
        return cur
      }
      cur = cur.parentNode
    }
    return null
  }
}

export class FakeDocument {
  activeElement: FakeElement | null = null
  private readonly listeners = new Map<string, Array<(event: unknown) => void>>()

  createElement(tagName: string): FakeElement {
    return new FakeElement(this, tagName)
  }

  createElementNS(_ns: string, tagName: string): FakeElement {
    return new FakeElement(this, tagName)
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    const list = this.listeners.get(type)
    if (!list) return
    const idx = list.indexOf(listener)
    if (idx >= 0) list.splice(idx, 1)
  }

  dispatchEvent(event: { type: string; key?: string; defaultPrevented?: boolean; preventDefault?: () => void }): void {
    for (const listener of this.listeners.get(event.type) ?? []) listener(event)
  }
}
