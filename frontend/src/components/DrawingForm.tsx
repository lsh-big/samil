import type { Options } from '../lib/types'
import { Field } from './ui'

export interface DrawingFormValue {
  drawing_no: string; title: string; project_id: string; product_model: string; drawing_type: string; customer: string
  export_country: string; designer: string; floors: string; rated_load_kg: string; speed_mps: string
  inverter_maker: string; control_method: string; notes: string; tags: string; access_level: 'normal' | 'restricted'
}

export const emptyForm: DrawingFormValue = {
  drawing_no: '', title: '', project_id: '', product_model: '', drawing_type: '', customer: '', export_country: '',
  designer: '', floors: '', rated_load_kg: '', speed_mps: '', inverter_maker: '', control_method: '', notes: '', tags: '',
  access_level: 'normal',
}

export function toPayload(v: DrawingFormValue, includeNo = true) {
  const num = (s: string) => (s.trim() === '' ? null : Number(s))
  const payload: Record<string, unknown> = {
    title: v.title.trim(), project_id: v.project_id ? Number(v.project_id) : null, product_model: v.product_model.trim(),
    drawing_type: v.drawing_type, customer: v.customer.trim(), export_country: v.export_country.trim(), designer: v.designer.trim(),
    floors: num(v.floors), rated_load_kg: num(v.rated_load_kg), speed_mps: num(v.speed_mps), inverter_maker: v.inverter_maker.trim(),
    control_method: v.control_method.trim(), notes: v.notes, tags: v.tags.split(',').map((t) => t.trim()).filter(Boolean).join(','),
    access_level: v.access_level,
  }
  if (includeNo) payload.drawing_no = v.drawing_no.trim()
  return payload
}

function Datalist({ id, values }: { id: string; values: string[] }) {
  return <datalist id={id}>{values.map((v) => <option key={v} value={v} />)}</datalist>
}

export default function DrawingForm({ value, onChange, options, editNo = true, canRestrict = false }: {
  value: DrawingFormValue; onChange: (v: DrawingFormValue) => void; options: Options | null; editNo?: boolean; canRestrict?: boolean
}) {
  const set = (k: keyof DrawingFormValue) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value })
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="도면 번호 *"><input className="input" value={value.drawing_no} onChange={set('drawing_no')} disabled={!editNo} required /></Field>
      <Field label="도면명 *" className="lg:col-span-2"><input className="input" value={value.title} onChange={set('title')} required /></Field>
      <Field label="프로젝트">
        <select className="input" value={value.project_id} onChange={set('project_id')}>
          <option value="">(미지정)</option>
          {options?.projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
        </select>
      </Field>
      <Field label="제품 모델명"><input className="input" list="dl-models" value={value.product_model} onChange={set('product_model')} /></Field>
      <Field label="도면 유형">
        <select className="input" value={value.drawing_type} onChange={set('drawing_type')}>
          <option value="">(선택)</option>
          {options?.drawing_types.map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <Field label="고객사"><input className="input" list="dl-customers" value={value.customer} onChange={set('customer')} /></Field>
      <Field label="수출 국가"><input className="input" list="dl-countries" value={value.export_country} onChange={set('export_country')} /></Field>
      <Field label="설계 담당자"><input className="input" list="dl-designers" value={value.designer} onChange={set('designer')} /></Field>
      <Field label="운행 층수"><input className="input" type="number" min={1} value={value.floors} onChange={set('floors')} /></Field>
      <Field label="정격하중 (kg)"><input className="input" type="number" min={0} value={value.rated_load_kg} onChange={set('rated_load_kg')} /></Field>
      <Field label="운행 속도 (m/s)"><input className="input" type="number" min={0} step={0.05} value={value.speed_mps} onChange={set('speed_mps')} /></Field>
      <Field label="인버터 제조사"><input className="input" list="dl-inverters" value={value.inverter_maker} onChange={set('inverter_maker')} /></Field>
      <Field label="제어 방식"><input className="input" list="dl-controls" value={value.control_method} onChange={set('control_method')} /></Field>
      <Field label="접근 등급">
        <select className="input" value={value.access_level} onChange={set('access_level')}>
          <option value="normal">일반</option>
          <option value="restricted" disabled={!canRestrict}>제한 (설계·관리자만 열람)</option>
        </select>
      </Field>
      <Field label="검색 태그 (쉼표로 구분)" className="sm:col-span-2 lg:col-span-3"><input className="input" value={value.tags} onChange={set('tags')} placeholder="예: 수출, 베트남, MRL" /></Field>
      <Field label="비고" className="sm:col-span-2 lg:col-span-3"><textarea className="input" rows={2} value={value.notes} onChange={set('notes')} /></Field>
      <Datalist id="dl-models" values={options?.product_models ?? []} />
      <Datalist id="dl-customers" values={options?.customers ?? []} />
      <Datalist id="dl-countries" values={options?.countries ?? []} />
      <Datalist id="dl-designers" values={options?.designers ?? []} />
      <Datalist id="dl-inverters" values={options?.inverter_makers ?? []} />
      <Datalist id="dl-controls" values={options?.control_methods ?? []} />
    </div>
  )
}
