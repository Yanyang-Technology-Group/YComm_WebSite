'use client';

import { useEffect, useState } from 'react';
import { Button, Input, Label, Spinner, Switch, TextArea, TextField, toast } from '@heroui/react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { FEATURE_SETTING_LABELS } from '../../lib/constants';

export function SettingsPanel() {
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [announcement, setAnnouncement] = useState('');
  const [bannedWordsText, setBannedWordsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ settings: Record<string, unknown> }>('/api/admin/settings');
      const data = res.settings ?? {};
      setSettings(data);
      setAnnouncement(typeof data.announcement === 'string' ? data.announcement : '');
      const words = Array.isArray(data.bannedWords) ? (data.bannedWords as string[]) : [];
      setBannedWordsText(words.join('\n'));
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveSetting = async (key: string, value: unknown) => {
    setSavingKey(key);
    try {
      await apiFetch('/api/admin/settings', { method: 'PATCH', body: { key, value } });
      setSettings((prev) => ({ ...prev, [key]: value }));
      toast.success('设置已保存');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner size="sm" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-separator pb-3">
        <h2 className="text-base font-semibold">站点设置与违禁词</h2>
        <p className="text-xs text-muted">实时开关写入数据库 settings 表，保存后立即生效。</p>
      </div>

      <div className="divide-y divide-separator border-b border-separator">
        {FEATURE_SETTING_LABELS.filter((item) => item.type === 'boolean').map((item) => (
          <div key={item.key} className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-medium">{item.label}</p>
              <p className="text-xs text-muted">{item.description}</p>
            </div>
            <Switch
              isSelected={Boolean(settings[item.key])}
              isDisabled={savingKey === item.key}
              onChange={(val) => void saveSetting(item.key, val)}
              aria-label={item.label}
            >
              <Switch.Content>
                <Switch.Control><Switch.Thumb /></Switch.Control>
              </Switch.Content>
            </Switch>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3 border-b border-separator pb-6">
        <TextField fullWidth>
          <Label>站点公告横幅</Label>
          <Input
            variant="secondary"
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="留空则隐藏首页顶部公告条"
          />
        </TextField>
        <div>
          <Button
            size="sm"
            variant="primary"
            isDisabled={savingKey === 'announcement'}
            onPress={() => void saveSetting('announcement', announcement.trim())}
          >
            保存公告
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <TextField fullWidth>
          <Label>违禁词列表（每行一个）</Label>
          <TextArea
            variant="secondary"
            rows={6}
            value={bannedWordsText}
            onChange={(e) => setBannedWordsText(e.target.value)}
            placeholder="每行输入一个违禁词…"
          />
        </TextField>
        <div>
          <Button
            size="sm"
            variant="primary"
            isDisabled={savingKey === 'bannedWords'}
            onPress={() => {
              const list = bannedWordsText
                .split('\n')
                .map((w) => w.trim())
                .filter(Boolean);
              void saveSetting('bannedWords', list);
            }}
          >
            保存违禁词
          </Button>
        </div>
      </section>
    </div>
  );
}
