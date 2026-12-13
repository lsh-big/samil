export interface User {
  id: number
  username: string
  full_name: string
  email: string
  department: string
  role: string
  role_label: string
  is_active: boolean
  created_at: string
  last_login_at: string | null
  permissions: string[]
}

export interface Version {
  id: number
  drawing_id: number
  version_no: number
  version_label: string
  original_filename: string
  file_ext: string
  file_size: number
  sha256: string
  page_count: number
  analysis_status: string
  change_note: string
  uploaded_by: string | null
  created_at: string
}

export interface Drawing {
  id: number
  drawing_no: string
  title: string
  project_id: number | null
  project_name: string | null
  product_model: string
  drawing_type: string
  customer: string
  export_country: string
  designer: string
  floors: number | null
  rated_load_kg: number | null
  speed_mps: number | null
  inverter_maker: string
  control_method: string
  review_status: string
  notes: string
  tags: string[]
  access_level: 'normal' | 'restricted'
  allow_external_ai: boolean
  is_demo: boolean
  favorite: boolean
  created_at: string
  updated_at: string
  current_version: Version | null
  version_count: number
  versions?: Version[]
  analysis?: DxfAnalysis | { message?: string } | null
  extracted_text?: string
}

export interface DxfAnalysis {
  dxf_version: string
  layers: string[]
  blocks: string[]
  block_inserts: Record<string, number>
  entity_counts: Record<string, number>
  texts: { text: string; layer: string }[]
}

export interface Activity {
  id: number
  user: string
  username: string | null
  action: string
  entity_type: string
  entity_id: number | null
  summary: string
  details: Record<string, unknown>
  ip_address: string
  created_at: string
}

export interface Project {
  id: number
  code: string
  name: string
  customer: string
  country: string
  product_model: string
  status: string
  manager: string | null
  due_date: string | null
  description: string
  is_demo: boolean
  drawing_count: number | null
  updated_at: string
}

export interface Options {
  drawing_types: string[]
  review_statuses: string[]
  customers: string[]
  countries: string[]
  product_models: string[]
  inverter_makers: string[]
  control_methods: string[]
  designers: string[]
  projects: { id: number; code: string; name: string }[]
  allowed_extensions: string[]
}

export interface Paged<T> {
  total: number
  page?: number
  size?: number
  items: T[]
}
