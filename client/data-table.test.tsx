import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const { useState, surface } = vi.hoisted(() => ({
  useState: vi.fn((value: unknown) => [value, vi.fn()]),
  surface: { layout: { compact: true }, theme: { colors: {} }, snapshot: { catalogId: "", components: { root: { id: "root", component: "constructor" } } } },
}));

vi.mock("react", async (importOriginal) => ({ ...await importOriginal<typeof import("react")>(), useState }));
vi.mock("react-native", () => ({ View: "View", Text: "Text", Pressable: "Pressable" }));
vi.mock("@getpaseo/plugin/client/ui", () => ({ Icon: "Icon", ScrollView: "ScrollView", TextInput: "TextInput" }));
vi.mock("./context", () => ({ useSurface: () => surface }));

import { DataTable } from "./data-table";
import { Node } from "./node";
import { BASIC_CATALOG_ID, EXTENDED_CATALOG_ID, type A2uiComponent } from "../shared/protocol";

function elements(node: unknown): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as ReactElement<Record<string, unknown>>;
  return [element, ...elements(element.props.children)];
}

describe("DataTable rendering", () => {
  const scope = { data: {}, scope: "/" };
  it("shows loading for missing bindings and an error for invalid values", () => {
    const render = (columns: A2uiComponent["columns"], rows: A2uiComponent["rows"]) =>
      DataTable({ component: { id: "root", component: "DataTable", columns, rows }, scope });
    expect(elements(render({ "@path": "/columns" }, []))[0].props.children).toBe("Loading table…");
    expect(elements(render([], { "@path": "/rows" }))[0].props.children).toBe("DataTable requires keyed columns and rows.");
  });

  it("stacks every labeled cell on compact screens", () => {
    const columns = Array.from({ length: 20 }, (_, i) => ({ key: `k${i}`, label: `Label ${i}` }));
    const row = Object.fromEntries(columns.map(({ key }, i) => [key, `Value ${i}`]));
    const tree = elements(DataTable({ component: { id: "root", component: "DataTable", columns, rows: [row] }, scope }));
    const cells = tree.filter((item) => item.props.role === "cell");
    expect(cells).toHaveLength(20);
    for (let i = 0; i < cells.length; i++) {
      const contents = elements(cells[i]).map((item) => item.props.children);
      expect(contents).toContain(`Label ${i}`);
      expect(contents).toContain(`Value ${i}`);
      expect(cells[i].props.style).toBeUndefined();
    }
    expect(tree.some((item) => item.type === "ScrollView")).toBe(false);
  });

  it("keeps each rendered row key when sorting moves it to a different page", () => {
    const component = {
      id: "root", component: "DataTable", pageSize: 1,
      columns: [{ key: "name", label: "Name" }],
      rows: [{ name: "Zoe" }, { name: "Ada" }],
    };
    const firstRow = () => elements(DataTable({ component, scope }))
      .find((element) => element.props.role === "row" && element.key !== null);
    expect(firstRow()?.key).toBe("0");
    useState.mockImplementationOnce(() => [{ key: "name", descending: false }, vi.fn()]);
    expect(firstRow()?.key).toBe("1");
    useState.mockImplementationOnce(() => [{ key: "name", descending: false }, vi.fn()]);
    useState.mockImplementationOnce(() => ["", vi.fn()]);
    useState.mockImplementationOnce(() => [1, vi.fn()]);
    expect(firstRow()?.key).toBe("0");
  });

  it("fits short columns and keeps headers and cells aligned across pages", () => {
    surface.layout.compact = false;
    try {
      const component = {
        id: "root", component: "DataTable", pageSize: 1,
        columns: [{ key: "id", label: "ID" }, { key: "notes", label: "Notes" }],
        rows: [{ id: 1, notes: "Short" }, { id: 2, notes: "A longer explanation that should wrap when space is limited." }],
      };
      const render = () => elements(DataTable({ component, scope }));
      const styles = (tree: ReturnType<typeof render>, role: string) =>
        tree.filter((element) => element.props.role === role).map((element) => element.props.style);
      const first = render();
      const widths = styles(first, "columnheader");
      expect(widths).toMatchObject([{ flexBasis: 60 }, { flexBasis: 324 }]);
      expect(styles(first, "cell")).toEqual(widths);
      useState.mockImplementationOnce((value) => [value, vi.fn()]);
      useState.mockImplementationOnce((value) => [value, vi.fn()]);
      useState.mockImplementationOnce(() => [1, vi.fn()]);
      expect(styles(render(), "cell")).toEqual(widths);
    } finally {
      surface.layout.compact = true;
    }
  });
});

it.each([BASIC_CATALOG_ID, EXTENDED_CATALOG_ID])("shows a placeholder for inherited component names in %s", (catalogId) => {
  surface.snapshot.catalogId = catalogId;
  const result = Node({ id: "root", scope: { data: {}, scope: "/" }, depth: 0, ancestry: [] });
  expect(elements(result)[0].props.text).toBe("Unsupported component constructor");
});
