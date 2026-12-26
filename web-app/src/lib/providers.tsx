import type { ReactNode } from 'react';
import { AuthProvider } from './auth';
import { LocationProvider } from './location';
import { WorkspaceProvider } from './workspace';

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <LocationProvider>{children}</LocationProvider>
      </WorkspaceProvider>
    </AuthProvider>
  );
}
