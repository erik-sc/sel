// The footer of a table (1.0.0): under every column, the calculation the view keeps for it. A
// column without one shows a faint "Calcular" while the table is hovered; a click goes on to the
// next calculation (shared/database/footer.ts), and after the last back to none.
import { useMemo } from 'react'
import type { JSX } from 'react'
import type { Block, DatabaseView, PropertySchema } from '@shared/types'
import * as L from '../logic'
import * as actions from '../actions'

export function TableFooter({
  databaseId,
  view,
  schema,
  props,
  widths,
  rows
}: {
  databaseId: string
  view: DatabaseView
  schema: L.Schema
  props: PropertySchema[]
  widths: number[]
  rows: Block[]
}): JSX.Element {
  // Rollups and formulas read other rows: the same context the cells use.
  const ctx = useMemo(
    () =>
      props.some((p) => p.type === 'rollup' || p.type === 'formula' || p.type === 'relation') ? actions.storeCellContext() : undefined,
    [props, rows]
  )
  return (
    <div className="db-tfoot" role="group" aria-label="Cálculos">
      <div className="db-gutter" aria-hidden="true" />
      {props.map((prop, index) => {
        const stored = view.footer?.[prop.id]
        const calc = stored && L.footerChoices(prop, schema).includes(stored) ? stored : null
        const number = L.isNumberColumn(prop, schema)
        const value = calc ? L.footerText(L.computeFooter(rows, prop, calc, ctx), calc, prop, schema, ctx) : ''
        const label = calc ? L.FOOTER_LABELS[calc] : ''
        return (
          <div key={prop.id} className={number ? 'db-tf is-number' : 'db-tf'} style={{ width: widths[index] }}>
            <button
              type="button"
              className={calc ? 'db-calc is-on' : 'db-calc'}
              title="Clique para trocar o cálculo"
              aria-label={calc ? `${prop.name}: ${label} ${value}. Trocar o cálculo` : `Calcular ${prop.name}`}
              onClick={() => actions.patchView(databaseId, view.id, (v, s) => L.setFooterCalc(v, prop.id, L.nextFooterCalc(prop, calc, s)))}
            >
              {calc ? (
                <>
                  <small>{label}</small> {value}
                </>
              ) : (
                'Calcular'
              )}
            </button>
          </div>
        )
      })}
    </div>
  )
}
