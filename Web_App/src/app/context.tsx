import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { DomainService, identity, config } from "../domain/services";
import type { State, User } from "../domain/models";
interface Context {
  state: State | null;
  user: User | null;
  accountId: string;
  setAccountId: (id: string) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  act: (action: string, payload: Record<string, unknown>) => Promise<void>;
  refresh: () => Promise<void>;
  error: string;
  notice: string;
  setNotice: (v: string) => void;
}
const C = createContext<Context>(null!);
export const useApp = () => useContext(C);
export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null),
    [user, setUser] = useState<User | null>(() => {
      try {
        const s = JSON.parse(sessionStorage.getItem("coj-session") || "null");
        return s && s.expires > Date.now() ? s.user : null;
      } catch {
        return null;
      }
    }),
    [accountId, setAccountId] = useState("a0"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function refresh() {
    try {
      setState(await DomainService.read());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (config.data === "mock" || user) void refresh();
  }, [user]);
  useEffect(() => {
    const fn = () => {
      setUser(null);
      setNotice("Your session expired. Sign in again.");
    };
    window.addEventListener("coj-expired", fn);
    const timer = setInterval(() => {
      const s = JSON.parse(sessionStorage.getItem("coj-session") || "null");
      if (s && s.expires < Date.now()) fn();
    }, 30000);
    return () => {
      window.removeEventListener("coj-expired", fn);
      clearInterval(timer);
    };
  }, []);
  async function login(email: string, password: string) {
    const u = await identity.login(email, password);
    setUser(u);
    sessionStorage.setItem(
      "coj-session",
      JSON.stringify({ user: u, expires: Date.now() + 3600000 }),
    );
  }
  async function logout() {
    await identity.logout();
    setUser(null);
  }
  async function act(action: string, payload: Record<string, unknown>) {
    if (!user) throw Error("Sign in first.");
    const next = await DomainService.execute(action, payload, user);
    setState(next);
    setNotice("Changes saved.");
  }
  return (
    <C.Provider
      value={{
        state,
        user,
        accountId,
        setAccountId,
        login,
        logout,
        act,
        refresh,
        error,
        notice,
        setNotice,
      }}
    >
      {children}
    </C.Provider>
  );
}
