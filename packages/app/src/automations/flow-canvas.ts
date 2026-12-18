import { createElement as h, useMemo } from "react"
import { createRoot, type Root } from "react-dom/client"
import { GrafloriaFlow, type EdgeSpec, type NodeProps, type NodeSpec } from "@grafloria/react"

export type FlowIconKind =
  | "calendar"
  | "bolt"
  | "check"
  | "checkCircle"
  | "chat"
  | "code"
  | "terminal"
  | "refresh"
  | "pause"
  | "globe"
  | "clock"

export type FlowNodeInput = {
  id: string
  kind: "process" | "decision"
  variant?: "standard" | "validate" | "pause" | "rerun"
  label: string
  body?: string
  icon?: FlowIconKind
  tone?: string
  x: number
  y: number
  width?: number
}

export type FlowEdgeInput = {
  id: string
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: string
  label?: string
  animated?: boolean
}

export type FlowData = {
  nodes: readonly FlowNodeInput[]
  edges: readonly FlowEdgeInput[]
}

function FlowIcon(props: { kind: FlowIconKind }) {
  const stroke = {
    viewBox: "0 0 24 24",
    width: 16,
    height: 16,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  }

  switch (props.kind) {
    case "calendar":
      return h(
        "svg",
        stroke,
        h("rect", { x: 3, y: 5, width: 18, height: 16, rx: 2 }),
        h("path", { d: "M3 10h18" }),
        h("path", { d: "M8 3v4M16 3v4" }),
      )
    case "bolt":
      return h(
        "svg",
        { viewBox: "0 0 24 24", width: 16, height: 16, fill: "currentColor", "aria-hidden": true },
        h("path", { d: "M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z" }),
      )
    case "check":
      return h("svg", stroke, h("path", { d: "M4 12.5l5.5 5.5L20 6.5" }))
    case "checkCircle":
      return h("svg", stroke, h("circle", { cx: 12, cy: 12, r: 9 }), h("path", { d: "M8.5 12.2l2.5 2.5 4.5-4.9" }))
    case "chat":
      return h("svg", stroke, h("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" }))
    case "code":
      return h("svg", stroke, h("path", { d: "M8 6l-5 6 5 6" }), h("path", { d: "M16 6l5 6-5 6" }))
    case "terminal":
      return h(
        "svg",
        stroke,
        h("rect", { x: 3, y: 4, width: 18, height: 16, rx: 2 }),
        h("path", { d: "M7 9l3 3-3 3" }),
        h("path", { d: "M12 15h5" }),
      )
    case "refresh":
      return h("svg", stroke, h("path", { d: "M21 12a9 9 0 1 1-2.64-6.36" }), h("path", { d: "M21 3v6h-6" }))
    case "pause":
      return h(
        "svg",
        { viewBox: "0 0 24 24", width: 16, height: 16, fill: "currentColor", "aria-hidden": true },
        h("rect", { x: 6, y: 4, width: 4, height: 16, rx: 1 }),
        h("rect", { x: 14, y: 4, width: 4, height: 16, rx: 1 }),
      )
    case "globe":
      return h(
        "svg",
        stroke,
        h("circle", { cx: 12, cy: 12, r: 9 }),
        h("path", { d: "M3 12h18" }),
        h("path", { d: "M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" }),
      )
    case "clock":
      return h("svg", stroke, h("circle", { cx: 12, cy: 12, r: 9 }), h("path", { d: "M12 7v5l3 2" }))
  }
}

function ProcessNode(props: NodeProps<FlowNodeInput>) {
  const { data } = props

  return h(
    "div",
    { className: "rf-node", "data-tone": data.tone, "data-selected": props.selected || undefined },
    h(
      "div",
      { className: "rf-node-head" },
      h("span", { className: "rf-node-icon" }, data.icon ? h(FlowIcon, { kind: data.icon }) : null),
      h("span", null, data.label),
    ),
    data.body ? h("p", { className: "rf-node-body" }, data.body) : null,
  )
}

function DecisionNode(props: NodeProps<FlowNodeInput>) {
  return h(
    "div",
    { className: "rf-decision", "data-selected": props.selected || undefined },
    h("div", { className: "rf-decision-diamond" }),
    h("span", { className: "rf-decision-label" }, props.data.label),
  )
}

const nodeTypes = { automation: ProcessNode, decision: DecisionNode }

function toNodes(data: FlowData): NodeSpec[] {
  return data.nodes.map((node) => ({
    id: node.id,
    type: node.kind === "decision" ? "decision" : "automation",
    custom: true,
    position: { x: node.x, y: node.y },
    size: { width: node.width ?? 200, height: node.kind === "decision" ? 150 : 104 },
    data: { ...node },
  }))
}

function toEdges(data: FlowData): EdgeSpec[] {
  return data.edges.map((edge) => {
    const mapped: EdgeSpec = {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edge.source === "rerun" ? "bezier" : "orthogonal",
    }

    if (edge.sourceHandle) mapped.sourceHandle = edge.sourceHandle

    if (edge.targetHandle) mapped.targetHandle = edge.targetHandle

    if (edge.label) {
      mapped.label = edge.label
      mapped.labelPlacement = "on"
      mapped.labelStyle = {
        color: "var(--v2-text-text-muted)",
        background: "var(--v2-background-bg-base)",
        fontSize: 11,
        fontWeight: "600",
        borderRadius: 999,
      }
    }

    if (edge.animated) mapped.style = { className: "automation-edge-animated", strokeDasharray: "6 6" }

    return mapped
  })
}

function Flow(props: { data: FlowData }) {
  const nodes = useMemo(() => toNodes(props.data), [props.data])
  const edges = useMemo(() => toEdges(props.data), [props.data])

  return h(GrafloriaFlow, {
    nodes,
    edges,
    nodeTypes,
    fitView: true,
    highlighterConfig: true,
    plugins: {
      background: { variant: "dots", gap: 22, size: 1.4, color: "var(--v2-border-border-base)" },
      controls: true,
      minimap: false,
    },
    tokenBridge: {
      "link.stroke": "var(--v2-border-border-strong)",
      "linkLabel.color": "var(--v2-text-text-muted)",
      "linkLabel.background": "var(--v2-background-bg-base)",
      "label.color": "var(--v2-text-text-base)",
      "label.muted": "var(--v2-text-text-faint)",
      "label.fontFamily": "var(--v2-font-family-sans)",
      "port.fill": "var(--v2-background-bg-base)",
      "node.fill": "var(--v2-background-bg-base)",
      "node.stroke": "var(--v2-border-border-muted)",
    },
    className: "automation-grafloria",
    style: { width: "100%", height: "100%" },
  })
}

/** Mounts the Grafloria diagram in a Solid-owned container; call `update` when the automation changes. */
export function mountAutomationFlow(container: HTMLElement, data: FlowData) {
  const root: Root = createRoot(container)
  root.render(h(Flow, { data }))

  return {
    update(next: FlowData) {
      root.render(h(Flow, { data: next }))
    },
    dispose() {
      root.unmount()
    },
  }
}
