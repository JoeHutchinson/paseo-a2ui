import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View, type ViewStyle } from "react-native";
import { tableCell, tableColumns, tableRows, visibleTableRows, type TableSort } from "../shared/data-table";
import { isBinding, toText, tryResolve, type EvalScope } from "../shared/expr";
import type { A2uiComponent } from "../shared/protocol";
import { useSurface } from "./context";

const horizontalPadding = 12;
const cell: ViewStyle = { flex: 1, paddingHorizontal: horizontalPadding, paddingVertical: 10, justifyContent: "center" };
const minimumColumnWidth = 60;
const maximumTextWidth = 300;

// shortcut: character widths are estimates, replace with host text measurement when the SDK exposes it.
function preferredTextWidth(text: string): number {
  let widest = 0;
  let line = 0;
  for (const char of text) {
    if (char === "\n" || char === "\r") line = 0;
    else line += char.codePointAt(0)! >= 0x2e80 ? 14 : 8;
    if (line >= maximumTextWidth) return maximumTextWidth;
    widest = Math.max(widest, line);
  }
  return widest;
}

export function DataTable({ component, scope }: { component: A2uiComponent; scope: EvalScope }) {
  const { theme, layout } = useSurface();
  const [sort, setSort] = useState<TableSort | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const resolved = (value: unknown) => tryResolve(value, scope);
  const columnValue = resolved(component.columns);
  const rowValue = resolved(component.rows);
  const columns = tableColumns.safeParse(columnValue);
  const rows = tableRows.safeParse(rowValue);
  const { foreground, foregroundMuted, border, surface1, surface2 } = theme.colors;
  const waitingColumns = isBinding(component.columns) && columnValue === undefined;
  const waitingRows = isBinding(component.rows) && rowValue === undefined;
  if ((!columns.success && !waitingColumns) || (!rows.success && !waitingRows)) {
    return <Text style={{ color: foregroundMuted }}>DataTable requires keyed columns and rows.</Text>;
  }
  if (!columns.success || !rows.success) {
    return <Text role="status" accessibilityLiveRegion="polite" style={{ color: foregroundMuted }}>Loading table…</Text>;
  }

  const title = toText(resolved(component.title));
  const searchable = resolved(component.searchable) === true;
  const visible = visibleTableRows(rows.data, columns.data, searchable ? query : "", sort);
  const configuredSize = resolved(component.pageSize);
  const size = typeof configuredSize === "number" && Number.isSafeInteger(configuredSize) && configuredSize > 0
    ? configuredSize
    : Math.max(visible.length, 1);
  const pages = Math.max(1, Math.ceil(visible.length / size));
  const current = Math.min(page, pages - 1);
  const rowStyle: ViewStyle = { flexDirection: "row", borderBottomWidth: 1, borderColor: border };
  const columnStyles: ViewStyle[] = layout.compact ? [] : columns.data.map(({ key, label }) => {
    // Reserve room for either sort indicator and size from the full data set.
    let textWidth = preferredTextWidth(`${label} ↑`);
    for (const row of rows.data) {
      if (textWidth >= maximumTextWidth) break;
      textWidth = Math.max(textWidth, preferredTextWidth(String(tableCell(row, key) ?? "")));
    }
    const preferredWidth = Math.max(minimumColumnWidth, textWidth + horizontalPadding * 2);
    return { flexBasis: preferredWidth, flexShrink: 1, minWidth: Math.min(preferredWidth, 120) };
  });
  const tableMinWidth = columnStyles.reduce((total, style) => total + Number(style.minWidth), 0);

  return (
    <View style={{ borderWidth: 1, borderColor: border, borderRadius: 12, backgroundColor: surface1, overflow: "hidden" }}>
      {!!title && <Text role="heading" style={{ color: foreground, fontSize: 16, fontWeight: "600", padding: 12 }}>{title}</Text>}
      {searchable && (
        <TextInput
          accessibilityLabel="Search table"
          placeholder="Search table"
          placeholderTextColor={foregroundMuted}
          value={query}
          onChangeText={(value) => { setQuery(value); setPage(0); }}
          style={{ margin: 8, padding: 8, borderWidth: 1, borderColor: border, borderRadius: 6, color: foreground }}
        />
      )}
      {(() => {
        const table = <View role="table" accessibilityLabel={title || undefined} style={{ flexGrow: 1, minWidth: tableMinWidth }}>
          <View role="row" style={[rowStyle, { backgroundColor: surface2, flexDirection: layout.compact ? "column" : "row" }]}>
            {columns.data.map(({ key, label, align }, index) => {
              const active = sort?.key === key;
              const direction = active ? (sort.descending ? "descending" : "ascending") : undefined;
              const arrow = direction === "ascending" ? "↑" : direction === "descending" ? "↓" : "";
              return (
                <View role="columnheader" key={index} style={columnStyles[index]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Sort by ${label}${direction ? `, sorted ${direction}` : ""}`}
                    onPress={() => { setSort({ key, descending: active && !sort.descending }); setPage(0); }}
                    style={[cell, { minHeight: 44 }]}
                  >
                    <Text style={{ color: foreground, fontWeight: "600", textAlign: align }}>
                      {arrow && align === "right" ? `${arrow} ${label}` : arrow ? `${label} ${arrow}` : label}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          {visible.slice(current * size, (current + 1) * size).map((row) => (
            <View role="row" key={rows.data.indexOf(row)} style={[rowStyle, layout.compact && { flexDirection: "column" }]}>
              {columns.data.map(({ key, label, align }, column) => (
                <View role="cell" key={column} style={columnStyles[column]}>
                  <View style={cell}>
                    {layout.compact && <Text style={{ color: foregroundMuted, fontWeight: "600" }}>{label}</Text>}
                    <Text selectable style={{ color: foreground, textAlign: align }}>{String(tableCell(row, key) ?? "")}</Text>
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>;
        return layout.compact ? table : <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ flexGrow: 1 }}>{table}</ScrollView>;
      })()}
      {visible.length === 0 && (
        <Text role="status" accessibilityLiveRegion="polite" style={{ color: foregroundMuted, padding: 12 }}>
          {searchable && query.trim() ? "No matching rows" : "No rows"}
        </Text>
      )}
      {pages > 1 && (
        <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 4 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: foregroundMuted }}>Page {current + 1} of {pages}</Text>
          {[-1, 1].map((step) => {
            const next = current + step;
            const disabled = next < 0 || next >= pages;
            return (
              <Pressable
                key={step}
                accessibilityRole="button"
                accessibilityLabel={step < 0 ? "Previous page" : "Next page"}
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => setPage(next)}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.35 : 1 }}
              >
                <Icon name={step < 0 ? "ChevronLeft" : "ChevronRight"} size={18} color={foreground} />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
