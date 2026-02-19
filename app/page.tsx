'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  RiChat3Fill,
  RiHistoryFill,
  RiSettings4Fill,
  RiSendPlaneFill,
  RiAddCircleFill,
  RiUser3Fill,
  RiRobot2Fill,
  RiMenuFoldFill,
  RiMenuUnfoldFill,
  RiSearchLine,
  RiTimeLine,
  RiCheckLine,
  RiCloseLine,
  RiBookOpenLine,
  RiLightbulbLine,
  RiArrowRightSLine,
  RiFileList3Line,
  RiDeleteBin6Line,
  RiInformationLine,
  RiEditLine,
  RiCheckboxCircleLine,
  RiLoader4Line,
} from 'react-icons/ri'

// --- Constants ---
const AGENT_ID = '69974be03b886b94bdf07612'

// --- Types ---
interface ConsultantResponse {
  advice: string
  sections: Array<{ title: string; content: string }>
  action_items: string[]
  summary: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  parsedResponse?: ConsultantResponse
  timestamp: number
  error?: boolean
}

interface Session {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  tags: string[]
}

interface AppSettings {
  domain: string
  responseStyle: 'concise' | 'detailed'
  memoryEnabled: boolean
}

// --- Helpers ---
function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

function parseAgentResponse(result: unknown): ConsultantResponse {
  let data = result
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch {
      return { advice: data as string, sections: [], action_items: [], summary: '' }
    }
  }
  if (data && typeof data === 'object' && 'response' in (data as Record<string, unknown>)) {
    const nested = (data as Record<string, unknown>).response
    if (nested && typeof nested === 'object' && 'result' in (nested as Record<string, unknown>)) {
      data = (nested as Record<string, unknown>).result
    }
  }
  const d = data as Record<string, unknown> | null | undefined
  return {
    advice: typeof d?.advice === 'string' ? d.advice : (typeof d?.text === 'string' ? d.text : (typeof d?.message === 'string' ? d.message : '')),
    sections: Array.isArray(d?.sections) ? d.sections : [],
    action_items: Array.isArray(d?.action_items) ? d.action_items : [],
    summary: typeof d?.summary === 'string' ? d.summary : '',
  }
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatDuration(start: number, end: number): string {
  const diff = Math.floor((end - start) / 60000)
  if (diff < 1) return 'Just now'
  if (diff < 60) return `${diff}m`
  const hours = Math.floor(diff / 60)
  const mins = diff % 60
  return `${hours}h ${mins}m`
}

function getSessionPreview(session: Session): string {
  if (session.messages.length === 0) return 'Empty consultation'
  const lastMsg = session.messages[session.messages.length - 1]
  const text = lastMsg.role === 'agent' ? (lastMsg.parsedResponse?.summary || lastMsg.content) : lastMsg.content
  return text.length > 80 ? text.substring(0, 80) + '...' : text
}

// --- Markdown Renderer ---
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 font-serif">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1 font-serif">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2 font-serif">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm leading-relaxed">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

// --- Sample Data ---
const SAMPLE_SESSIONS: Session[] = [
  {
    id: 'sample-1',
    title: 'Market Entry Strategy for SaaS Product',
    messages: [
      { id: 's1m1', role: 'user', content: 'I want to enter the European SaaS market with our project management tool. What strategy would you recommend?', timestamp: Date.now() - 3600000 },
      { id: 's1m2', role: 'agent', content: '', parsedResponse: { advice: 'Entering the European SaaS market requires a phased approach focused on compliance, localization, and strategic partnerships. Begin with GDPR-compliant infrastructure and target the UK and DACH regions first due to their high SaaS adoption rates and English-language business culture.', sections: [{ title: 'Phase 1: Compliance & Infrastructure', content: 'Ensure full GDPR compliance, set up EU-based data centers (AWS Frankfurt or Azure Netherlands), and implement data residency options. This is non-negotiable for enterprise clients.' }, { title: 'Phase 2: Market Selection', content: 'Start with UK, Germany, and Netherlands. These markets have the highest SaaS adoption rates in Europe and strong English-language business environments.' }, { title: 'Phase 3: Go-to-Market', content: 'Partner with local resellers and system integrators. Attend SaaStr Europa, SaaS Growth in Dublin, and Web Summit. Consider a freemium model to build initial traction.' }], action_items: ['Conduct GDPR compliance audit within 30 days', 'Set up EU data center infrastructure', 'Hire a European market lead with local expertise', 'Develop localized pricing for EUR and GBP', 'Identify 5 potential reseller partners in UK and Germany'], summary: 'A three-phase European market entry strategy focusing on compliance, strategic market selection (UK/DACH), and partner-driven go-to-market execution.' }, timestamp: Date.now() - 3500000 },
    ],
    createdAt: Date.now() - 3600000,
    updatedAt: Date.now() - 3500000,
    tags: ['Strategy', 'Market Entry'],
  },
  {
    id: 'sample-2',
    title: 'Optimizing Engineering Team Productivity',
    messages: [
      { id: 's2m1', role: 'user', content: 'Our engineering team of 40 has been struggling with productivity. Sprint velocity has dropped 30% over 3 months. How can we turn this around?', timestamp: Date.now() - 86400000 },
      { id: 's2m2', role: 'agent', content: '', parsedResponse: { advice: 'A 30% velocity drop signals systemic issues beyond individual performance. Common root causes include technical debt accumulation, process overhead, unclear priorities, and team burnout. A diagnostic approach combining qualitative interviews with quantitative metrics analysis will help identify and address the specific causes.', sections: [{ title: 'Diagnostic Framework', content: 'Run a Developer Experience (DevEx) survey covering three dimensions: flow state frequency, feedback loops quality, and cognitive load. Pair this with DORA metrics analysis to identify bottlenecks objectively.' }, { title: 'Quick Wins (Week 1-2)', content: 'Reduce meeting load by 40% using async standup tools. Implement no-meeting Wednesdays. Review and streamline the PR review process to reduce cycle time.' }], action_items: ['Deploy DevEx survey to all engineers this week', 'Analyze DORA metrics (lead time, deployment frequency, MTTR, change failure rate)', 'Implement no-meeting Wednesdays starting next sprint', 'Schedule 1-on-1s with tech leads to identify hidden blockers', 'Review and reduce CI/CD pipeline times'], summary: 'Systematic approach to diagnosing and resolving engineering productivity decline through DevEx surveys, DORA metrics, and targeted process improvements.' }, timestamp: Date.now() - 86300000 },
    ],
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now() - 86300000,
    tags: ['Operations', 'Engineering'],
  },
  {
    id: 'sample-3',
    title: 'Financial Planning for Series B',
    messages: [
      { id: 's3m1', role: 'user', content: 'We are preparing for a Series B round. ARR is $5M growing at 120% YoY. What should we focus on?', timestamp: Date.now() - 172800000 },
      { id: 's3m2', role: 'agent', content: '', parsedResponse: { advice: 'At $5M ARR with 120% YoY growth, you are in a strong position for Series B. Focus on demonstrating capital efficiency, unit economics maturity, and a clear path to $20M+ ARR. Investors at this stage care about retention metrics, sales efficiency, and market expansion potential.', sections: [{ title: 'Key Metrics to Optimize', content: 'Net Revenue Retention should be above 120%. Gross margins should exceed 75%. CAC payback period should be under 18 months. Magic Number should be above 0.75. Prepare a detailed cohort analysis showing improving retention trends.' }], action_items: ['Build a detailed financial model showing path to $20M ARR', 'Prepare cohort analysis for last 8 quarters', 'Calculate and present LTV:CAC ratios by segment', 'Develop a clear use-of-funds plan tied to growth milestones', 'Start building relationships with target investors 3-6 months before raise'], summary: 'Series B preparation strategy focusing on unit economics, retention metrics, and demonstrating a clear path to $20M+ ARR with strong capital efficiency.' }, timestamp: Date.now() - 172700000 },
    ],
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 172700000,
    tags: ['Finance', 'Fundraising'],
  },
]

// --- Agent Response Renderer ---
function AgentResponseDisplay({ response }: { response: ConsultantResponse }) {
  const hasAdvice = !!response.advice
  const hasSections = Array.isArray(response.sections) && response.sections.length > 0
  const hasActionItems = Array.isArray(response.action_items) && response.action_items.length > 0
  const hasSummary = !!response.summary

  if (!hasAdvice && !hasSections && !hasActionItems && !hasSummary) {
    return <p className="text-sm text-muted-foreground">No structured response available.</p>
  }

  return (
    <div className="space-y-4">
      {hasAdvice && (
        <div>
          {renderMarkdown(response.advice)}
        </div>
      )}

      {hasSections && (
        <div className="space-y-3 mt-3">
          {response.sections.map((section, idx) => (
            <div key={idx} className="bg-background/50 rounded-lg p-3 border border-border/30">
              <h4 className="font-semibold text-sm font-serif mb-1.5 flex items-center gap-2">
                <RiBookOpenLine className="w-3.5 h-3.5 text-accent-foreground opacity-70 shrink-0" />
                {section?.title ?? 'Section'}
              </h4>
              <div className="text-sm leading-relaxed text-muted-foreground">
                {renderMarkdown(section?.content ?? '')}
              </div>
            </div>
          ))}
        </div>
      )}

      {hasActionItems && (
        <div className="mt-3 bg-background/50 rounded-lg p-3 border border-border/30">
          <h4 className="font-semibold text-sm font-serif mb-2 flex items-center gap-2">
            <RiCheckboxCircleLine className="w-3.5 h-3.5 text-accent-foreground opacity-70 shrink-0" />
            Action Items
          </h4>
          <ul className="space-y-1.5">
            {response.action_items.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm leading-relaxed">
                <RiCheckLine className="w-3.5 h-3.5 mt-1 text-accent-foreground opacity-60 shrink-0" />
                <span>{typeof item === 'string' ? item : String(item)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasSummary && (
        <div className="mt-3 rounded-lg p-3 bg-primary/5 border border-primary/10">
          <div className="flex items-center gap-2 mb-1">
            <RiLightbulbLine className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Summary</span>
          </div>
          <p className="text-sm leading-relaxed text-foreground/80">{response.summary}</p>
        </div>
      )}
    </div>
  )
}

// --- Error Boundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Main Page Component ---
export default function Page() {
  // --- State ---
  const [currentView, setCurrentView] = useState<'chat' | 'history' | 'settings'>('chat')
  const [sessions, setSessions] = useState<Session[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string>('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [settings, setSettings] = useState<AppSettings>({ domain: 'General', responseStyle: 'detailed', memoryEnabled: true })
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleInput, setTitleInput] = useState('')
  const [userId] = useState(() => 'user_' + Math.random().toString(36).substr(2, 9))
  const [sessionId, setSessionId] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Agent activity monitoring
  const agentActivity = useLyzrAgentEvents(sessionId)

  // --- LocalStorage Persistence ---
  useEffect(() => {
    try {
      const stored = localStorage.getItem('consultai_sessions')
      const storedSettings = localStorage.getItem('consultai_settings')
      const storedCurrentId = localStorage.getItem('consultai_current_session')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed)
          if (storedCurrentId) {
            setCurrentSessionId(storedCurrentId)
          } else {
            setCurrentSessionId(parsed[0].id)
          }
        }
      }
      if (storedSettings) {
        const parsedSettings = JSON.parse(storedSettings)
        setSettings(prev => ({ ...prev, ...parsedSettings }))
      }
    } catch {
      // Ignore parse errors
    }
  }, [])

  useEffect(() => {
    if (sessions.length > 0 && !sessions.some(s => s.id === 'sample-1')) {
      try {
        localStorage.setItem('consultai_sessions', JSON.stringify(sessions))
        localStorage.setItem('consultai_current_session', currentSessionId)
      } catch {
        // Ignore quota errors
      }
    }
  }, [sessions, currentSessionId])

  useEffect(() => {
    try {
      localStorage.setItem('consultai_settings', JSON.stringify(settings))
    } catch {
      // Ignore
    }
  }, [settings])

  // --- Computed ---
  const displaySessions = sampleDataOn ? SAMPLE_SESSIONS : sessions
  const currentSession = displaySessions.find(s => s.id === currentSessionId) || null
  const currentMessages = currentSession?.messages || []

  // --- Auto Scroll ---
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [currentMessages.length, isLoading])

  // --- Session Management ---
  const createNewSession = useCallback(() => {
    const newSession: Session = {
      id: generateId(),
      title: 'New Consultation',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tags: [settings.domain],
    }
    setSessions(prev => [newSession, ...prev])
    setCurrentSessionId(newSession.id)
    setCurrentView('chat')
    setInputValue('')
  }, [settings.domain])

  const deleteSession = useCallback((sessionIdToDelete: string) => {
    setSessions(prev => {
      const filtered = prev.filter(s => s.id !== sessionIdToDelete)
      if (currentSessionId === sessionIdToDelete) {
        if (filtered.length > 0) {
          setCurrentSessionId(filtered[0].id)
        } else {
          setCurrentSessionId('')
        }
      }
      return filtered
    })
  }, [currentSessionId])

  const updateSessionTitle = useCallback((sId: string, newTitle: string) => {
    setSessions(prev => prev.map(s => s.id === sId ? { ...s, title: newTitle, updatedAt: Date.now() } : s))
  }, [])

  // --- Send Message ---
  const handleSend = useCallback(async () => {
    const message = inputValue.trim()
    if (!message || isLoading || sampleDataOn) return

    let activeSessionId = currentSessionId
    if (!activeSessionId || !sessions.find(s => s.id === activeSessionId)) {
      const newSession: Session = {
        id: generateId(),
        title: message.length > 50 ? message.substring(0, 50) + '...' : message,
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        tags: [settings.domain],
      }
      setSessions(prev => [newSession, ...prev])
      setCurrentSessionId(newSession.id)
      activeSessionId = newSession.id
    }

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: message,
      timestamp: Date.now(),
    }

    setSessions(prev => prev.map(s => {
      if (s.id === activeSessionId) {
        const isFirst = s.messages.length === 0
        return {
          ...s,
          messages: [...s.messages, userMsg],
          title: isFirst ? (message.length > 50 ? message.substring(0, 50) + '...' : message) : s.title,
          updatedAt: Date.now(),
        }
      }
      return s
    }))

    setInputValue('')
    setIsLoading(true)
    setSessionId(activeSessionId)
    agentActivity.setProcessing(true)

    try {
      const contextPrefix = settings.domain !== 'General' ? `[Domain: ${settings.domain}] [Style: ${settings.responseStyle}] ` : `[Style: ${settings.responseStyle}] `
      const result = await callAIAgent(contextPrefix + message, AGENT_ID, {
        user_id: userId,
        session_id: activeSessionId,
      })

      if (result.success) {
        const parsed = parseAgentResponse(result?.response?.result)
        const fallbackText = result?.response?.message || result?.response?.result?.text || ''

        const agentMsg: ChatMessage = {
          id: generateId(),
          role: 'agent',
          content: parsed.advice || fallbackText || JSON.stringify(result?.response?.result ?? ''),
          parsedResponse: parsed,
          timestamp: Date.now(),
        }

        setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, messages: [...s.messages, agentMsg], updatedAt: Date.now() } : s))
      } else {
        const errorMsg: ChatMessage = {
          id: generateId(),
          role: 'agent',
          content: result?.error || 'An error occurred while processing your request. Please try again.',
          timestamp: Date.now(),
          error: true,
        }
        setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, messages: [...s.messages, errorMsg], updatedAt: Date.now() } : s))
      }
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        content: 'Network error. Please check your connection and try again.',
        timestamp: Date.now(),
        error: true,
      }
      setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, messages: [...s.messages, errorMsg], updatedAt: Date.now() } : s))
    } finally {
      setIsLoading(false)
      agentActivity.setProcessing(false)
    }
  }, [inputValue, isLoading, currentSessionId, sessions, settings, userId, sampleDataOn, agentActivity])

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  // --- Filtered History ---
  const filteredSessions = displaySessions.filter(s => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return s.title.toLowerCase().includes(q) || s.tags.some(t => t.toLowerCase().includes(q)) || s.messages.some(m => m.content.toLowerCase().includes(q))
  })

  // --- Render Sidebar ---
  function renderSidebar() {
    return (
      <div className={cn("flex flex-col h-full bg-card border-r border-border/40 transition-all duration-300", sidebarCollapsed ? 'w-16' : 'w-[260px]')}>
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border/30">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <RiRobot2Fill className="w-4.5 h-4.5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-sm font-semibold font-serif tracking-wide">ConsultAI</h1>
                <p className="text-[10px] text-muted-foreground tracking-wider uppercase">Expert Advisor</p>
              </div>
            </div>
          )}
          <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="p-2 rounded-lg hover:bg-secondary/60 transition-colors text-muted-foreground hover:text-foreground">
            {sidebarCollapsed ? <RiMenuUnfoldFill className="w-4 h-4" /> : <RiMenuFoldFill className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation */}
        <div className="p-3 space-y-1">
          {[
            { view: 'chat' as const, icon: RiChat3Fill, label: 'Chat Console' },
            { view: 'history' as const, icon: RiHistoryFill, label: 'History' },
            { view: 'settings' as const, icon: RiSettings4Fill, label: 'Settings' },
          ].map(item => (
            <button key={item.view} onClick={() => setCurrentView(item.view)} className={cn("flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm transition-all duration-200", currentView === item.view ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground')}>
              <item.icon className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="tracking-wide">{item.label}</span>}
            </button>
          ))}
        </div>

        <Separator className="mx-3 bg-border/30" />

        {/* New Consultation Button */}
        <div className="p-3">
          <button onClick={createNewSession} className={cn("flex items-center gap-2 w-full px-3 py-2.5 rounded-lg text-sm bg-accent/10 text-accent-foreground hover:bg-accent/20 transition-colors border border-accent/20", sidebarCollapsed && 'justify-center px-2')}>
            <RiAddCircleFill className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="tracking-wide">New Consultation</span>}
          </button>
        </div>

        {/* Session List */}
        {!sidebarCollapsed && (
          <div className="flex-1 overflow-hidden flex flex-col">
            <div className="px-4 py-2">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">Recent Sessions</span>
            </div>
            <ScrollArea className="flex-1 px-2">
              <div className="space-y-1 pb-4">
                {displaySessions.length === 0 && (
                  <p className="px-3 py-4 text-xs text-muted-foreground text-center">No sessions yet. Start a new consultation.</p>
                )}
                {displaySessions.slice(0, 15).map(session => (
                  <button key={session.id} onClick={() => { setCurrentSessionId(session.id); setCurrentView('chat') }} className={cn("w-full text-left px-3 py-2.5 rounded-lg transition-all duration-200 group", currentSessionId === session.id && currentView === 'chat' ? 'bg-secondary shadow-sm' : 'hover:bg-secondary/50')}>
                    <p className="text-sm font-medium truncate leading-relaxed">{session.title}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{getSessionPreview(session)}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <RiTimeLine className="w-2.5 h-2.5 text-muted-foreground" />
                      <span className="text-[10px] text-muted-foreground">{formatTimestamp(session.updatedAt)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {/* Agent Info */}
        {!sidebarCollapsed && (
          <div className="p-3 border-t border-border/30">
            <div className="bg-secondary/40 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-1">
                <div className={cn("w-2 h-2 rounded-full", isLoading ? 'bg-amber-500 animate-pulse' : 'bg-green-500')} />
                <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Consultant Agent</span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">AI-powered expert advisor for strategy, finance, operations, and more.</p>
            </div>
          </div>
        )}
      </div>
    )
  }

  // --- Render Chat View ---
  function renderChatView() {
    return (
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/30 bg-card/50">
          <div className="flex items-center gap-3">
            {editingTitle && currentSession ? (
              <div className="flex items-center gap-2">
                <Input value={titleInput} onChange={(e) => setTitleInput(e.target.value)} className="h-8 text-sm w-64 bg-background" onKeyDown={(e) => { if (e.key === 'Enter') { updateSessionTitle(currentSession.id, titleInput); setEditingTitle(false) } }} autoFocus />
                <button onClick={() => { if (currentSession) { updateSessionTitle(currentSession.id, titleInput); setEditingTitle(false) } }} className="p-1.5 rounded hover:bg-secondary"><RiCheckLine className="w-4 h-4 text-green-600" /></button>
                <button onClick={() => setEditingTitle(false)} className="p-1.5 rounded hover:bg-secondary"><RiCloseLine className="w-4 h-4 text-destructive" /></button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-serif font-semibold tracking-wide">{currentSession?.title || 'Start a New Consultation'}</h2>
                {currentSession && (
                  <button onClick={() => { setTitleInput(currentSession.title); setEditingTitle(true) }} className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"><RiEditLine className="w-3.5 h-3.5" /></button>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            {currentSession && (
              <Badge variant="secondary" className="text-[10px] font-normal tracking-wider">
                <RiTimeLine className="w-3 h-3 mr-1" />
                {formatDuration(currentSession.createdAt, currentSession.updatedAt)}
              </Badge>
            )}
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch id="sample-toggle" checked={sampleDataOn} onCheckedChange={setSampleDataOn} />
            </div>
          </div>
        </div>

        {/* Messages */}
        <ScrollArea className="flex-1 px-6 py-4">
          <div className="max-w-3xl mx-auto space-y-6">
            {currentMessages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-5">
                  <RiRobot2Fill className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-xl font-serif font-semibold mb-2 tracking-wide">Start Your Consultation</h3>
                <p className="text-sm text-muted-foreground max-w-md leading-relaxed mb-6">Ask any business question and receive structured, expert advice with actionable recommendations tailored to your needs.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
                  {['How should we approach market expansion?', 'What are the best practices for team scaling?', 'Help me build a financial model', 'Optimize our product development process'].map((suggestion, idx) => (
                    <button key={idx} onClick={() => { setInputValue(suggestion) }} className="text-left px-4 py-3 rounded-lg border border-border/40 bg-card hover:bg-secondary/50 transition-colors text-sm text-muted-foreground hover:text-foreground leading-relaxed">
                      <RiArrowRightSLine className="w-3.5 h-3.5 inline mr-1.5 opacity-50" />{suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {currentMessages.map(msg => (
              <div key={msg.id} className={cn("flex gap-3", msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                {msg.role === 'agent' && (
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-1">
                    <RiRobot2Fill className="w-4 h-4 text-primary" />
                  </div>
                )}
                <div className={cn("max-w-[80%] rounded-xl px-4 py-3 shadow-sm", msg.role === 'user' ? 'bg-primary text-primary-foreground' : msg.error ? 'bg-destructive/10 border border-destructive/20' : 'bg-card border border-border/30')}>
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed">{msg.content}</p>
                  ) : msg.parsedResponse && (msg.parsedResponse.advice || (Array.isArray(msg.parsedResponse.sections) && msg.parsedResponse.sections.length > 0)) ? (
                    <AgentResponseDisplay response={msg.parsedResponse} />
                  ) : (
                    <div className="text-sm leading-relaxed">
                      {msg.error && <RiInformationLine className="w-4 h-4 text-destructive inline mr-1.5" />}
                      {renderMarkdown(msg.content)}
                    </div>
                  )}
                  <p className={cn("text-[10px] mt-2 opacity-60", msg.role === 'user' ? 'text-primary-foreground text-right' : 'text-muted-foreground')}>
                    {formatTimestamp(msg.timestamp)}
                  </p>
                </div>
                {msg.role === 'user' && (
                  <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center shrink-0 mt-1">
                    <RiUser3Fill className="w-4 h-4 text-foreground/70" />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3 justify-start">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-1">
                  <RiRobot2Fill className="w-4 h-4 text-primary" />
                </div>
                <div className="bg-card border border-border/30 rounded-xl px-5 py-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <RiLoader4Line className="w-4 h-4 text-primary animate-spin" />
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">Analyzing your query...</p>
                      {agentActivity.lastThinkingMessage && (
                        <p className="text-xs text-muted-foreground/70 italic max-w-md truncate">{agentActivity.lastThinkingMessage}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1.5 mt-3">
                    <div className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input Bar */}
        <div className="px-6 py-4 border-t border-border/30 bg-card/50">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-3">
              <div className="flex-1 relative">
                <Textarea ref={textareaRef} value={inputValue} onChange={(e) => setInputValue(e.target.value)} onKeyDown={handleKeyDown} placeholder="Ask your consulting question..." className="min-h-[44px] max-h-[120px] resize-none bg-background border-border/40 pr-12 text-sm leading-relaxed" rows={1} disabled={isLoading || sampleDataOn} />
              </div>
              <Button onClick={handleSend} disabled={!inputValue.trim() || isLoading || sampleDataOn} className="h-11 px-5 shrink-0 bg-primary hover:bg-primary/90 shadow-sm">
                {isLoading ? <RiLoader4Line className="w-4 h-4 animate-spin" /> : <RiSendPlaneFill className="w-4 h-4" />}
              </Button>
            </div>
            {sampleDataOn && (
              <p className="text-xs text-muted-foreground mt-2 text-center">Turn off Sample Data to send messages to the AI consultant.</p>
            )}
          </div>
        </div>
      </div>
    )
  }

  // --- Render History View ---
  function renderHistoryView() {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/30 bg-card/50">
          <div>
            <h2 className="text-lg font-serif font-semibold tracking-wide">Consultation History</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{filteredSessions.length} session{filteredSessions.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <RiSearchLine className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search sessions..." className="pl-9 h-9 w-64 text-sm bg-background" />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle-hist" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch id="sample-toggle-hist" checked={sampleDataOn} onCheckedChange={setSampleDataOn} />
            </div>
          </div>
        </div>

        <ScrollArea className="flex-1 px-6 py-4">
          {filteredSessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center mb-5">
                <RiFileList3Line className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-serif font-semibold mb-2">No Consultations Yet</h3>
              <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
                {searchQuery ? 'No sessions match your search query. Try different terms.' : 'Start your first consultation to see it appear here. Your sessions will be saved for future reference.'}
              </p>
              {!searchQuery && (
                <Button onClick={() => { createNewSession(); setCurrentView('chat') }} className="mt-5 bg-primary hover:bg-primary/90">
                  <RiAddCircleFill className="w-4 h-4 mr-2" />Start Consultation
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 max-w-6xl mx-auto">
              {filteredSessions.map(session => (
                <Card key={session.id} className="cursor-pointer hover:shadow-md transition-all duration-200 bg-card border-border/30 group" onClick={() => { setCurrentSessionId(session.id); setCurrentView('chat') }}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between">
                      <CardTitle className="text-sm font-serif font-semibold leading-relaxed line-clamp-2">{session.title}</CardTitle>
                      {!sampleDataOn && (
                        <button onClick={(e) => { e.stopPropagation(); deleteSession(session.id) }} className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-all shrink-0">
                          <RiDeleteBin6Line className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed mb-3">{getSessionPreview(session)}</p>
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      {Array.isArray(session.tags) && session.tags.map((tag, idx) => (
                        <Badge key={idx} variant="secondary" className="text-[10px] font-normal">{tag}</Badge>
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1"><RiChat3Fill className="w-3 h-3" />{session.messages.length} messages</span>
                      <span className="flex items-center gap-1"><RiTimeLine className="w-3 h-3" />{formatTimestamp(session.createdAt)}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    )
  }

  // --- Render Settings View ---
  function renderSettingsView() {
    const domains = ['General', 'Strategy', 'Finance', 'Operations', 'Marketing', 'Technology']
    return (
      <div className="flex flex-col h-full">
        <div className="px-6 py-4 border-b border-border/30 bg-card/50">
          <h2 className="text-lg font-serif font-semibold tracking-wide">Settings</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Configure your consulting experience</p>
        </div>

        <ScrollArea className="flex-1 px-6 py-6">
          <div className="max-w-xl mx-auto space-y-6">
            {/* Domain */}
            <Card className="bg-card border-border/30 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-serif tracking-wide">Consulting Domain</CardTitle>
                <p className="text-xs text-muted-foreground leading-relaxed">Choose a specialization area for more targeted advice.</p>
              </CardHeader>
              <CardContent>
                <Select value={settings.domain} onValueChange={(val) => setSettings(prev => ({ ...prev, domain: val }))}>
                  <SelectTrigger className="bg-background">
                    <SelectValue placeholder="Select domain" />
                  </SelectTrigger>
                  <SelectContent>
                    {domains.map(d => (
                      <SelectItem key={d} value={d}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex flex-wrap gap-2 mt-3">
                  {domains.map(d => (
                    <button key={d} onClick={() => setSettings(prev => ({ ...prev, domain: d }))} className={cn("px-3 py-1.5 rounded-full text-xs border transition-all", settings.domain === d ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/40 text-muted-foreground border-border/30 hover:bg-secondary')}>
                      {d}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Response Style */}
            <Card className="bg-card border-border/30 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-serif tracking-wide">Response Style</CardTitle>
                <p className="text-xs text-muted-foreground leading-relaxed">Choose how detailed the consultant responses should be.</p>
              </CardHeader>
              <CardContent>
                <div className="flex gap-3">
                  {(['concise', 'detailed'] as const).map(style => (
                    <button key={style} onClick={() => setSettings(prev => ({ ...prev, responseStyle: style }))} className={cn("flex-1 px-4 py-3 rounded-lg border text-sm transition-all", settings.responseStyle === style ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/30 text-muted-foreground border-border/30 hover:bg-secondary')}>
                      <span className="font-medium capitalize">{style}</span>
                      <p className="text-[10px] mt-1 opacity-80">{style === 'concise' ? 'Brief, focused answers' : 'In-depth analysis & detail'}</p>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Memory Toggle */}
            <Card className="bg-card border-border/30 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-serif tracking-wide">Conversation Memory</CardTitle>
                <p className="text-xs text-muted-foreground leading-relaxed">Enable to retain context across messages within a session.</p>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{settings.memoryEnabled ? 'Enabled' : 'Disabled'}</p>
                    <p className="text-xs text-muted-foreground">{settings.memoryEnabled ? 'Context is carried across messages' : 'Each message is treated independently'}</p>
                  </div>
                  <Switch checked={settings.memoryEnabled} onCheckedChange={(val) => setSettings(prev => ({ ...prev, memoryEnabled: val }))} />
                </div>
              </CardContent>
            </Card>

            {/* Agent Info */}
            <Card className="bg-card border-border/30 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-serif tracking-wide">Agent Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <RiRobot2Fill className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Consultant Agent</p>
                    <p className="text-[10px] text-muted-foreground font-mono">{AGENT_ID}</p>
                  </div>
                  <div className="ml-auto flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-green-500" />
                    <span className="text-[10px] text-muted-foreground">Active</span>
                  </div>
                </div>
                <Separator className="bg-border/30" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  AI-powered expert advisor that provides structured business advice, generates consultation summaries, and delivers actionable recommendations across multiple domains.
                </p>
              </CardContent>
            </Card>
          </div>
        </ScrollArea>
      </div>
    )
  }

  // --- Main Render ---
  return (
    <ErrorBoundary>
      <div className="min-h-screen h-screen bg-background text-foreground flex overflow-hidden">
        {/* Sidebar */}
        {renderSidebar()}

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0 h-full">
          {currentView === 'chat' && renderChatView()}
          {currentView === 'history' && renderHistoryView()}
          {currentView === 'settings' && renderSettingsView()}
        </div>

        {/* Agent Activity Panel (hidden by default in the component itself) */}
        <AgentActivityPanel
          isConnected={agentActivity.isConnected}
          events={agentActivity.events}
          thinkingEvents={agentActivity.thinkingEvents}
          lastThinkingMessage={agentActivity.lastThinkingMessage}
          activeAgentId={agentActivity.activeAgentId}
          activeAgentName={agentActivity.activeAgentName}
          isProcessing={agentActivity.isProcessing}
        />
      </div>
    </ErrorBoundary>
  )
}
