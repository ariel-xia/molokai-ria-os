'use client'

import { useState, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { format } from 'date-fns'
import type { Document } from '@/lib/api-client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  FolderIcon,
  FolderOpenIcon,
  DocumentTextIcon,
  DocumentArrowDownIcon,
  TrashIcon,
  CloudArrowUpIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  DocumentChartBarIcon,
  ReceiptPercentIcon,
  ClipboardDocumentListIcon,
  IdentificationIcon,
  EllipsisVerticalIcon,
} from '@heroicons/react/24/outline'
import { clsx } from 'clsx'

type Folder = 'all' | 'Statements' | 'Tax' | 'Planning' | 'Account' | 'Other'

const FOLDERS: { key: Folder; label: string; icon: React.ElementType; color: string }[] = [
  { key: 'all', label: 'All Documents', icon: DocumentTextIcon, color: 'text-molokai-slate' },
  { key: 'Statements', label: 'Statements', icon: DocumentChartBarIcon, color: 'text-blue-600' },
  { key: 'Tax', label: 'Tax Documents', icon: ReceiptPercentIcon, color: 'text-amber-600' },
  { key: 'Planning', label: 'Planning', icon: ClipboardDocumentListIcon, color: 'text-emerald-600' },
  { key: 'Account', label: 'Account Docs', icon: IdentificationIcon, color: 'text-purple-600' },
  { key: 'Other', label: 'Other', icon: FolderIcon, color: 'text-molokai-slate' },
]

// Mock documents
const MOCK_DOCS: Document[] = [
  { id: '1', name: 'Q4 2025 Account Statement.pdf', folder: 'Statements', mimeType: 'application/pdf', size: 892400, uploadedAt: '2026-01-15T10:00:00Z', uploadedBy: 'system' },
  { id: '2', name: 'Q3 2025 Account Statement.pdf', folder: 'Statements', mimeType: 'application/pdf', size: 754200, uploadedAt: '2025-10-15T10:00:00Z', uploadedBy: 'system' },
  { id: '3', name: 'Q2 2025 Account Statement.pdf', folder: 'Statements', mimeType: 'application/pdf', size: 801500, uploadedAt: '2025-07-15T10:00:00Z', uploadedBy: 'system' },
  { id: '4', name: '2024 Tax Summary - Form 1099.pdf', folder: 'Tax', mimeType: 'application/pdf', size: 234600, uploadedAt: '2025-02-10T10:00:00Z', uploadedBy: 'advisor' },
  { id: '5', name: '2024 Form 1099-DIV.pdf', folder: 'Tax', mimeType: 'application/pdf', size: 156800, uploadedAt: '2025-02-10T10:00:00Z', uploadedBy: 'advisor' },
  { id: '6', name: 'Investment Policy Statement 2025.pdf', folder: 'Planning', mimeType: 'application/pdf', size: 1240000, uploadedAt: '2025-01-20T10:00:00Z', uploadedBy: 'advisor' },
  { id: '7', name: 'Financial Plan 2025 Update.pdf', folder: 'Planning', mimeType: 'application/pdf', size: 3450000, uploadedAt: '2025-01-20T10:00:00Z', uploadedBy: 'advisor' },
  { id: '8', name: 'Client Agreement.pdf', folder: 'Account', mimeType: 'application/pdf', size: 456000, uploadedAt: '2020-03-01T10:00:00Z', uploadedBy: 'system' },
  { id: '9', name: 'W-9 Form.pdf', folder: 'Account', mimeType: 'application/pdf', size: 123000, uploadedAt: '2020-03-01T10:00:00Z', uploadedBy: 'client' },
  { id: '10', name: 'Beneficiary Designation Form.pdf', folder: 'Account', mimeType: 'application/pdf', size: 234000, uploadedAt: '2021-05-12T10:00:00Z', uploadedBy: 'client' },
]

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const UPLOAD_BY_LABELS: Record<string, string> = {
  system: 'Molokai',
  advisor: 'Advisor',
  client: 'You',
}

interface UploadingFile {
  name: string
  progress: number
  done: boolean
}

export default function FileBrowser() {
  const [activeFolder, setActiveFolder] = useState<Folder>('all')
  const [search, setSearch] = useState('')
  const [documents, setDocuments] = useState<Document[]>(MOCK_DOCS)
  const [uploading, setUploading] = useState<UploadingFile[]>([])
  const [isDragOver, setIsDragOver] = useState(false)
  const [selectedDoc, setSelectedDoc] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const filtered = documents.filter((d) => {
    const matchFolder = activeFolder === 'all' || d.folder === activeFolder
    const matchSearch = !search || d.name.toLowerCase().includes(search.toLowerCase())
    return matchFolder && matchSearch
  })

  const folderCounts = FOLDERS.reduce((acc, f) => {
    if (f.key === 'all') {
      acc[f.key] = documents.length
    } else {
      acc[f.key] = documents.filter((d) => d.folder === f.key).length
    }
    return acc
  }, {} as Record<Folder, number>)

  const simulateUpload = (files: FileList) => {
    const newUploads: UploadingFile[] = Array.from(files).map((f) => ({
      name: f.name, progress: 0, done: false,
    }))
    setUploading((prev) => [...prev, ...newUploads])

    newUploads.forEach((upload, idx) => {
      let progress = 0
      const interval = setInterval(() => {
        progress += Math.random() * 25 + 10
        if (progress >= 100) {
          progress = 100
          clearInterval(interval)
          setUploading((prev) =>
            prev.map((u) => u.name === upload.name ? { ...u, progress: 100, done: true } : u)
          )
          // Add to documents list
          setTimeout(() => {
            const newDoc: Document = {
              id: Date.now().toString(),
              name: upload.name,
              folder: activeFolder === 'all' ? 'Other' : activeFolder,
              mimeType: 'application/octet-stream',
              size: Math.random() * 1000000,
              uploadedAt: new Date().toISOString(),
              uploadedBy: 'client',
            }
            setDocuments((prev) => [newDoc, ...prev])
            setUploading((prev) => prev.filter((u) => u.name !== upload.name))
          }, 1000)
        } else {
          setUploading((prev) =>
            prev.map((u) => u.name === upload.name ? { ...u, progress: Math.round(progress) } : u)
          )
        }
      }, 200)
    })
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    if (e.dataTransfer.files.length) simulateUpload(e.dataTransfer.files)
  }, [activeFolder])

  const handleDelete = (id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id))
    setSelectedDoc(null)
  }

  return (
    <div className="flex gap-6 h-full">
      {/* Folder Sidebar */}
      <div className="w-52 flex-shrink-0">
        <div className="space-y-0.5">
          {FOLDERS.map((folder) => {
            const isActive = activeFolder === folder.key
            const FolderIconEl = isActive && folder.key !== 'all' ? FolderOpenIcon : folder.icon
            return (
              <button
                key={folder.key}
                onClick={() => setActiveFolder(folder.key)}
                className={clsx(
                  'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-body transition-colors',
                  isActive
                    ? 'bg-molokai-navy text-white'
                    : 'text-molokai-slate hover:bg-molokai-off-white hover:text-molokai-navy'
                )}
              >
                <FolderIconEl className={clsx('w-4 h-4 flex-shrink-0', isActive ? 'text-molokai-gold' : folder.color)} />
                <span className="flex-1 text-left truncate">{folder.label}</span>
                <span className={clsx('text-xs rounded-full px-1.5 py-0.5', isActive ? 'bg-white/20 text-white' : 'bg-molokai-border text-molokai-slate')}>
                  {folderCounts[folder.key] || 0}
                </span>
              </button>
            )
          })}
        </div>

        {/* Upload Button */}
        <div className="mt-6">
          <Button
            variant="gold"
            size="sm"
            fullWidth
            leftIcon={<CloudArrowUpIcon className="w-4 h-4" />}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload File
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => e.target.files && simulateUpload(e.target.files)}
            className="hidden"
          />
        </div>
      </div>

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Search */}
        <div className="relative mb-4">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-molokai-slate" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents..."
            className="w-full pl-9 pr-4 py-2.5 rounded-lg border border-molokai-border text-sm font-body bg-white focus:outline-none focus:ring-2 focus:ring-molokai-gold/30 focus:border-molokai-gold"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2">
              <XMarkIcon className="w-4 h-4 text-molokai-slate hover:text-molokai-navy" />
            </button>
          )}
        </div>

        {/* Upload Progress */}
        <AnimatePresence>
          {uploading.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-4 space-y-2"
            >
              {uploading.map((u) => (
                <div key={u.name} className="bg-molokai-off-white border border-molokai-border rounded-lg px-4 py-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-body text-molokai-navy truncate max-w-xs">{u.name}</p>
                    <span className="text-xs text-molokai-slate font-body ml-2">{u.done ? 'Complete' : `${u.progress}%`}</span>
                  </div>
                  <div className="h-1.5 bg-molokai-border rounded-full overflow-hidden">
                    <motion.div
                      className={clsx('h-full rounded-full transition-colors', u.done ? 'bg-molokai-success' : 'bg-molokai-gold')}
                      animate={{ width: `${u.progress}%` }}
                      transition={{ duration: 0.3 }}
                    />
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Drop Zone */}
        <div
          className={clsx(
            'border-2 border-dashed rounded-xl p-4 mb-4 text-center transition-all',
            isDragOver
              ? 'border-molokai-gold bg-molokai-gold/5'
              : 'border-molokai-border hover:border-molokai-gold/40 hover:bg-molokai-off-white'
          )}
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <CloudArrowUpIcon className={clsx('w-6 h-6 mx-auto mb-1', isDragOver ? 'text-molokai-gold' : 'text-molokai-slate-light')} />
          <p className="text-xs text-molokai-slate font-body">
            Drop files here or <span className="text-molokai-gold font-medium cursor-pointer">browse</span>
          </p>
        </div>

        {/* Document List */}
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FolderOpenIcon className="w-12 h-12 text-molokai-border mb-3" />
              <p className="text-sm text-molokai-slate font-body">No documents found</p>
            </div>
          ) : (
            <div className="space-y-1">
              {filtered.map((doc) => (
                <div
                  key={doc.id}
                  className={clsx(
                    'flex items-center gap-3 px-4 py-3 rounded-lg border transition-all cursor-pointer group',
                    selectedDoc === doc.id
                      ? 'border-molokai-gold bg-molokai-gold/5'
                      : 'border-transparent hover:bg-molokai-off-white hover:border-molokai-border'
                  )}
                  onClick={() => setSelectedDoc(selectedDoc === doc.id ? null : doc.id)}
                >
                  <DocumentTextIcon className="w-8 h-8 text-molokai-gold flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-heading font-medium text-molokai-navy truncate">{doc.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-molokai-slate-light font-body">
                        {format(new Date(doc.uploadedAt), 'MMM d, yyyy')}
                      </span>
                      <span className="text-xs text-molokai-slate-light">·</span>
                      <span className="text-xs text-molokai-slate-light font-body">{formatSize(doc.size)}</span>
                      <span className="text-xs text-molokai-slate-light">·</span>
                      <Badge variant="default" size="sm">
                        {UPLOAD_BY_LABELS[doc.uploadedBy] || doc.uploadedBy}
                      </Badge>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className={clsx(
                    'flex items-center gap-1 transition-opacity',
                    selectedDoc === doc.id || 'opacity-0 group-hover:opacity-100'
                  )}>
                    <button
                      className="p-1.5 rounded-lg hover:bg-molokai-off-white text-molokai-slate hover:text-molokai-navy transition-colors"
                      title="Download"
                      onClick={(e) => { e.stopPropagation(); alert(`Downloading: ${doc.name}`) }}
                    >
                      <DocumentArrowDownIcon className="w-4 h-4" />
                    </button>
                    <button
                      className="p-1.5 rounded-lg hover:bg-red-50 text-molokai-slate hover:text-molokai-danger transition-colors"
                      title="Delete"
                      onClick={(e) => { e.stopPropagation(); handleDelete(doc.id) }}
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
