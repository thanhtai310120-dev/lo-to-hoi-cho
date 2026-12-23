import type { PersonaId } from '../engine/types'
export interface Persona { id: PersonaId; name: string; blurb: string; rate: number; intro: number; after: number; rhyme: boolean; dress: string; accent: string }
export const PERSONAS: Persona[] = [
  { id: 'coba', name: 'Cô Ba Duyên', blurb: 'Hô bằng vần như gánh lô tô: mỗi con số một câu thơ', rate: 1, intro: 0.12, after: 0.35, rhyme: true, dress: '#C8102E', accent: '#FFC629' },
  { id: 'maikim', name: 'Chị Mai Kim', blurb: 'Dẫn kiểu game show: giới thiệu gọn rồi đọc số', rate: 1.04, intro: 0.75, after: 0.25, rhyme: false, dress: '#5B2A9D', accent: '#FF8A3D' },
  { id: 'utron', name: 'Út Rộn', blurb: 'Giọng lanh, nhịp nhanh, gần như chỉ đọc số', rate: 1.14, intro: 0.15, after: 0.1, rhyme: false, dress: '#0F7A5A', accent: '#FFE08A' },
]
export const personaOf = (id: PersonaId) => PERSONAS.find((p) => p.id === id) ?? PERSONAS[0]
