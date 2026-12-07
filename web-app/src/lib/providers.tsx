import type { ReactNode } from 'react';
import { AuthProvider } from './auth';
import { WorkspaceProvider } from './workspace';

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <WorkspaceProvider>{children}</WorkspaceProvider>
    </AuthProvider>
  );
}
