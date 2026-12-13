import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/hooks/useAuth'
import { Router } from '@/router'
import { queryClient } from '@/lib/queryClient'
import { ChunkErrorBoundary } from '@/components/shared/ChunkErrorBoundary'
import { AppBootstrap } from '@/components/app/AppBootstrap'
import { PWAProvider } from '@/pwa/PWAProvider'
import './App.css'

function App() {
  return (
    <PWAProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ChunkErrorBoundary>
            <AppBootstrap>
              <Router />
            </AppBootstrap>
          </ChunkErrorBoundary>
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </QueryClientProvider>
    </PWAProvider>
  )
}

export default App
