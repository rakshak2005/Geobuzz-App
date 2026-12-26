import { playAlarm } from './alarm';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, friendlyError } from './api';
import { useAuth } from './auth';
import type { HistoryEntry, Rule, RuleDraft } from './types';

interface WorkspaceState {
  rules: Rule[];
  history: HistoryEntry[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  saveRule: (draft: RuleDraft, id?: string) => Promise<boolean>;
  toggleRule: (rule: Rule) => Promise<void>;
  deleteRule: (rule: Rule) => Promise<boolean>;
  testRule: (rule: Rule) => Promise<void>;
  clearHistory: () => Promise<boolean>;
  dismissError: () => void;
}

const WorkspaceContext = createContext<WorkspaceState | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [rules, setRules] = useState<Rule[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [rulesResult, historyResult] = await Promise.all([
        api.listRules(),
        api.listHistory(),
      ]);
      setRules(rulesResult.data ?? []);
      setHistory(historyResult.data ?? []);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setRules([]);
      setHistory([]);
      return;
    }
    void refresh();
  }, [user, refresh]);

  const saveRule = useCallback(
    async (draft: RuleDraft, id?: string) => {
      try {
        const result = id
          ? await api.updateRule(id, draft)
          : await api.createRule(draft);
        setRules((current) => {
          if (id) {
            return current.map((rule) => (rule.id === id ? result.data : rule));
          }
          return [result.data, ...current];
        });
        return true;
      } catch (err) {
        setError(friendlyError(err));
        return false;
      }
    },
    [],
  );

  const toggleRule = useCallback(async (rule: Rule) => {
    // Optimistic: the switch should feel instant.
    setRules((current) =>
      current.map((item) =>
        item.id === rule.id ? { ...item, isActive: !item.isActive } : item,
      ),
    );
    try {
      const result = await api.toggleRule(rule.id);
      setRules((current) =>
        current.map((item) => (item.id === rule.id ? result.data : item)),
      );
    } catch (err) {
      setRules((current) =>
        current.map((item) =>
          item.id === rule.id ? { ...item, isActive: rule.isActive } : item,
        ),
      );
      setError(friendlyError(err));
    }
  }, []);

  const deleteRule = useCallback(async (rule: Rule) => {
    // Optimistic: drop the card immediately, restore it if the API rejects.
    setRules((current) => current.filter((item) => item.id !== rule.id));
    try {
      await api.deleteRule(rule.id);
      return true;
    } catch (err) {
      setRules((current) =>
        current.some((item) => item.id === rule.id)
          ? current
          : [rule, ...current],
      );
      setError(friendlyError(err));
      return false;
    }
  }, []);

  const testRule = useCallback(async (rule: Rule) => {
    if (rule.action.type !== 'ALARM') {
      setError('This action must be tested on your Android phone. No action was executed.');
      return;
    }
    const trigger = rule.trigger.type === 'EXIT' ? 'EXIT' : rule.trigger.type === 'NEAR' ? 'NEAR' : 'ENTER';
    try {
      await playAlarm(rule.action.alarmDurationSeconds ?? 15, rule.name);
      const result = await api.createHistory({
        ruleId: rule.id,
        ruleName: rule.name,
        locationName: rule.location.name,
        triggerType: trigger,
        actionType: rule.action.type,
        status: 'SUCCESS',
        message: 'Browser alarm audio started by manual test. This does not test background location triggering.',
      });
      setHistory((current) => [result.data, ...current]);
    } catch (err) {
      setError(friendlyError(err));
    }
  }, []);

  const clearHistory = useCallback(async () => {
    try {
      await api.clearHistory();
      setHistory([]);
      return true;
    } catch (err) {
      setError(friendlyError(err));
      return false;
    }
  }, []);

  const value = useMemo<WorkspaceState>(
    () => ({
      rules,
      history,
      loading,
      error,
      refresh,
      saveRule,
      toggleRule,
      deleteRule,
      testRule,
      clearHistory,
      dismissError: () => setError(null),
    }),
    [
      rules,
      history,
      loading,
      error,
      refresh,
      saveRule,
      toggleRule,
      deleteRule,
      testRule,
      clearHistory,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceState {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used inside <WorkspaceProvider>');
  }
  return context;
}
