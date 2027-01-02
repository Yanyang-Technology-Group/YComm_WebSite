'use client';

import { useEffect, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Label, Modal, Popover, Spinner, TextField, toast } from '@heroui/react';
import { Plus, X } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { UserAvatar } from './UserIdentity';

interface Account {
  slot: number | 'current';
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  role: string;
}

export function AccountSwitcher({ anchor, open, setOpen, signedIn }: {
  anchor: RefObject<HTMLButtonElement | null>;
  open: boolean;
  setOpen: (open: boolean) => void;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState<Account | null>(null);
  const [confirmation, setConfirmation] = useState('');

  const loadAccounts = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const data = await apiFetch<{ accounts: Account[] }>('/api/auth/accounts');
      setAccounts(data.accounts);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void loadAccounts();
  }, [open]);

  const add = async () => {
    setBusy(true);
    try {
      if (signedIn) await apiFetch('/api/auth/accounts/save', { method: 'POST' });
      setOpen(false);
      router.push('/login?add=1');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const activate = async (account: Account) => {
    setBusy(true);
    try {
      await apiFetch('/api/auth/accounts/switch', { method: 'POST', body: { slot: account.slot, userId: account.id } });
      window.location.assign('/');
    } catch (err) {
      toast.danger(getErrorMessage(err));
      await loadAccounts();
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing || confirmation !== '我已确定') return;
    setBusy(true);
    try {
      const { active } = await apiFetch<{ active: boolean }>('/api/auth/accounts/remove', {
        method: 'POST', body: { slot: removing.slot, userId: removing.id, confirmation },
      });
      if (removing.slot === 'current') {
        window.location.assign(active ? '/' : '/login');
        return;
      }
      setRemoving(null);
      toast.success('已移除账号');
      setOpen(true);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Popover isOpen={open} onOpenChange={setOpen}>
        <Popover.Content triggerRef={anchor} placement="right" className="w-72 max-w-[calc(100vw-1.5rem)]">
          <Popover.Dialog className="flex flex-col gap-2">
            <Popover.Heading>切换账号</Popover.Heading>
            {loading ? (
              <p role="status" className="flex items-center gap-2 py-3 text-sm text-muted"><Spinner size="sm" />加载账号…</p>
            ) : failed ? (
              <Button size="sm" variant="ghost" onPress={() => void loadAccounts()}>无法读取账号，重试</Button>
            ) : accounts.length === 0 ? (
              <p className="py-2 text-sm text-muted">暂无已保存的账号</p>
            ) : (
              <ul aria-label="已保存的账号" className="flex flex-col gap-1">
                {accounts.map((account) => (
                  <li key={account.id} className="flex min-w-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      className="min-w-0 flex-1 justify-start px-1 text-left"
                      isDisabled={busy || account.slot === 'current'}
                      onPress={() => void activate(account)}
                    >
                      <UserAvatar name={account.displayName} avatarPath={account.avatarPath} role={account.role} />
                      <span className="truncate">{account.displayName}</span>
                      <span className="shrink-0 text-xs text-muted">{account.slot === 'current' ? '当前' : ''}</span>
                    </Button>
                    <Button
                      isIconOnly size="sm" variant="ghost" className="text-danger"
                      aria-label={`移除账号 ${account.username}`} isDisabled={busy}
                      onPress={() => { setOpen(false); setConfirmation(''); setRemoving(account); }}
                    >
                      <X className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button size="sm" variant="secondary" isDisabled={busy} onPress={() => void add()}>
              <Plus className="size-4" /> 添加其他账号
            </Button>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
      <Modal.Backdrop isOpen={Boolean(removing)} onOpenChange={(next) => { if (!next && !busy) setRemoving(null); }}>
        <Modal.Container size="sm">
          <Modal.Dialog>
            <Modal.Header><Modal.Heading>移除此浏览器上的账号？</Modal.Heading></Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">将退出「{removing?.displayName}」在此处保存的会话，不会删除社区账号。</p>
              <TextField value={confirmation} onChange={setConfirmation}>
                <Label>输入「我已确定」以确认</Label>
                <Input autoComplete="off" />
              </TextField>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" isDisabled={busy} onPress={() => { setRemoving(null); setOpen(true); }}>取消</Button>
              <Button variant="danger" isDisabled={busy || confirmation !== '我已确定'} onPress={() => void remove()}>移除账号</Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  );
}
