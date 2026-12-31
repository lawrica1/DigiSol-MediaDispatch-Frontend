'use client';
/**
 * Audience & Geo (3.5): tag posts with places, the store and branch locator (Google Maps when a key is set, otherwise a
 * drawn map of Cameroon plus a table), geographic campaign targets, an aggregated heatmap by region, and contact lists
 * with consent evidence and SMS broadcasts (consented contacts only, quiet hours, STOP/ARRET).
 */
import { MapPin, Tags } from 'lucide-react';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import type { Me } from '@/lib/types';
import { toast } from '@/lib/toast';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, useAction, useFmt } from '../engage/shared';
import { SandboxBanner, StatusBadge } from './shared';

interface Region {
  capital: string;
  lat: number;
  lng: number;
}
interface MapConfig {
  browserKey: string | null;
  regions: Record<string, Region>;
}
interface Place {
  id: string;
  name: string;
  kind: 'branch' | 'store' | 'venue' | 'office';
  address: string;
  city: string | null;
  region: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  hours: Record<string, string>;
  public: boolean;
  placeId: string | null;
  posts: number;
}
interface Pin {
  id: string;
  label: string;
  lat: number;
  lng: number;
  size?: number;
  note?: string;
}

// ── Map: Google Maps when a browser key is configured, otherwise a drawn outline box of Cameroon ───────────────

const BOUNDS = { minLat: 1.6, maxLat: 13.1, minLng: 8.4, maxLng: 16.2 };
let mapsLoading: Promise<void> | null = null;
function loadMaps(key: string): Promise<void> {
  const w = window as unknown as { google?: { maps?: unknown } };
  if (w.google?.maps) return Promise.resolve();
  mapsLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=__mdMapsReady&region=CM`;
    s.async = true;
    (window as unknown as Record<string, unknown>).__mdMapsReady = () => resolve();
    s.onerror = () => {
      mapsLoading = null;
      reject(new Error('maps'));
    };
    document.head.appendChild(s);
  });
  return mapsLoading;
}

function GoogleMap({ apiKey, pins, label }: { apiKey: string; pins: Pin[]; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    loadMaps(apiKey).then(
      () => {
        if (!alive || !el.current) return;
        type G = {
          maps: { Map: new (e: HTMLElement, o: object) => unknown; Marker: new (o: object) => unknown };
        };
        const g = (window as unknown as { google: G }).google;
        const map = g.maps.Map
          ? new g.maps.Map(el.current, {
              center: { lat: 5.7, lng: 12.3 },
              zoom: 6,
              mapTypeControl: false,
              streetViewControl: false,
            })
          : null;
        for (const p of pins)
          new g.maps.Marker({ map, position: { lat: p.lat, lng: p.lng }, title: p.label });
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [apiKey, pins]);
  if (failed) return <DrawnMap pins={pins} label={label} />;
  return (
    <div
      ref={el}
      role="img"
      aria-label={label}
      className="h-80 w-full rounded-md border border-line bg-panel"
    />
  );
}

/** No map service: positions drawn inside Cameroon's bounding box, labelled in text (the table carries the detail). */
function DrawnMap({ pins, label }: { pins: Pin[]; label: string }) {
  const W = 320;
  const H = 440;
  const x = (lng: number) => ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * W;
  const y = (lat: number) => H - ((lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * H;
  const [hover, setHover] = useState<Pin | null>(null);
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox={`-10 -10 ${W + 20} ${H + 20}`} className="h-80 w-auto" role="img" aria-label={label}>
        <rect x={0} y={0} width={W} height={H} rx={8} className="fill-panel stroke-line" strokeWidth={1} />
        {pins.map((p) => {
          const r = Math.max(5, Math.min(22, p.size ?? 6));
          return (
            <g
              key={p.id}
              onMouseEnter={() => setHover(p)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(p)}
              onBlur={() => setHover(null)}
              tabIndex={0}
            >
              <circle
                cx={x(p.lng)}
                cy={y(p.lat)}
                r={r}
                className="fill-navy/70 stroke-card"
                strokeWidth={2}
              />
              <circle cx={x(p.lng)} cy={y(p.lat)} r={Math.max(r, 12)} fill="transparent">
                <title>{`${p.label}${p.note ? ` · ${p.note}` : ''}`}</title>
              </circle>
              <text x={x(p.lng) + r + 3} y={y(p.lat) + 4} className="fill-ink text-[11px]">
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="h-4 text-xs text-ink-soft" aria-live="polite">
        {hover ? `${hover.label}${hover.note ? ` · ${hover.note}` : ''}` : ''}
      </figcaption>
    </figure>
  );
}

function MapView({ cfg, pins, label }: { cfg: MapConfig | null; pins: Pin[]; label: string }) {
  if (cfg?.browserKey) return <GoogleMap apiKey={cfg.browserKey} pins={pins} label={label} />;
  return <DrawnMap pins={pins} label={label} />;
}

const KINDS = ['branch', 'store', 'venue', 'office'] as const;
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

/** Audience & Geo › Location Tagging: which place each post is about. */
export function LocationTagging({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const posts =
    useResource<
      { id: string; title: string; status: string; locationId: string | null; updatedAt: string }[]
    >('/geo/posts');
  const places = useResource<Place[]>('/geo/locations');
  const act = useAction();
  const [onlyTagged, setOnlyTagged] = useState(false);
  const edit = can(me.roles, 'post:create');
  if (posts.error) return <Failed error={posts.error} />;
  if (!posts.data || !places.data) return <Loading as="dashboard" />;
  const tag = async (postId: string, locationId: string) => {
    if (
      (await act.run(
        `/geo/posts/${postId}/location`,
        { method: 'PUT', body: { locationId: locationId || null } },
        t('tagSaved'),
      )) !== null
    )
      void posts.reload();
  };
  const tagged = posts.data.filter((p) => p.locationId);
  const rows = onlyTagged ? tagged : posts.data;
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi icon={MapPin} label={t('places')} value={places.data.length} href="/geo/store-branch-locator" />
        <Kpi
          icon={Tags}
          label={t('postsTagged')}
          value={`${f.short(tagged.length)} / ${f.short(posts.data.length)}`}
          onClick={() => setOnlyTagged(!onlyTagged)}
          active={onlyTagged}
          target="tagged-posts"
        />
      </div>
      <Card id="tagged-posts">
        <CardTitle>{t('recentPosts')}</CardTitle>
        <p className="text-xs text-ink-soft">{t('tagHelp')}</p>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('post')}</TableHead>
                <TableHead>{t('statusLabel')}</TableHead>
                <TableHead>{t('place')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="max-w-[24rem] truncate">{p.title}</TableCell>
                  <TableCell>
                    <StatusBadge status={p.status} />
                  </TableCell>
                  <TableCell>
                    <SelectField
                      aria-label={t('placeFor', { post: p.title.slice(0, 40) })}
                      className="h-8"
                      value={p.locationId ?? ''}
                      disabled={!edit || act.busy}
                      onChange={(e) => void tag(p.id, e.target.value)}
                    >
                      <option value="">{t('noPlace')}</option>
                      {places.data!.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </SelectField>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noPosts')}</Empty>
        )}
        <ActionResult error={act.error} />
      </Card>
    </div>
  );
}

const blankPlace = {
  name: '',
  kind: 'branch' as Place['kind'],
  address: '',
  city: '',
  region: '',
  lat: null as number | null,
  lng: null as number | null,
  phone: '',
  hours: {} as Record<string, string>,
  public: true,
};

/** Audience & Geo › Store / Branch Locator: the places customers can find, on a map and in a table. */
export function StoreBranchLocator({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const cfg = useResource<MapConfig>('/geo/config');
  const res = useResource<Place[]>('/geo/locations');
  const manage = can(me.roles, 'contact:manage');
  const act = useAction();
  const [form, setForm] = useState(blankPlace);
  const [editing, setEditing] = useState<string | null>(null);
  if (res.error) return <Failed error={res.error} />;
  if (!res.data || !cfg.data) return <Loading as="split" />;
  const regions = Object.keys(cfg.data.regions);
  const pins: Pin[] = res.data
    .filter((l) => l.lat !== null && l.lng !== null)
    .map((l) => ({
      id: l.id,
      label: l.name,
      lat: l.lat!,
      lng: l.lng!,
      note: [l.city, l.address].filter(Boolean).join(', '),
    }));
  const geocode = async () => {
    const r = await act.run<{
      found: boolean;
      lat?: number;
      lng?: number;
      city?: string | null;
      region?: string | null;
    }>('/geo/geocode', {
      method: 'POST',
      body: { address: [form.address, form.city].filter(Boolean).join(', ') },
    });
    if (!r) return;
    if (!r.found) return toast(t('geocodeNone'), 'info');
    setForm({
      ...form,
      lat: r.lat ?? null,
      lng: r.lng ?? null,
      city: form.city || r.city || '',
      region: form.region || r.region || '',
    });
    toast(t('geocodeFound'));
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...form,
      city: form.city || undefined,
      region: form.region || undefined,
      phone: form.phone || undefined,
    };
    const ok = await act.run(
      editing ? `/geo/locations/${editing}` : '/geo/locations',
      { method: editing ? 'PUT' : 'POST', body },
      t('placeSaved'),
    );
    if (ok) {
      setForm(blankPlace);
      setEditing(null);
      void res.reload();
    }
  };
  const remove = async (id: string) => {
    if ((await act.run(`/geo/locations/${id}`, { method: 'DELETE' }, t('placeRemoved'))) !== null)
      void res.reload();
  };
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card>
          <CardTitle>{t('map')}</CardTitle>
          {!cfg.data.browserKey ? <p className="text-xs text-ink-faint">{t('mapFallback')}</p> : null}
          <MapView cfg={cfg.data} pins={pins} label={t('mapLabel', { n: pins.length })} />
        </Card>
        <Card>
          <CardTitle>{t('places')}</CardTitle>
          {res.data.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('name')}</TableHead>
                  <TableHead>{t('kindLabel')}</TableHead>
                  <TableHead>{t('cityRegion')}</TableHead>
                  <TableHead>{t('phone')}</TableHead>
                  <TableHead>{t('public')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.data.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <b>{l.name}</b>
                      <span className="block text-xs text-ink-soft">{l.address}</span>
                    </TableCell>
                    <TableCell>{t(`placeKind.${l.kind}` as never)}</TableCell>
                    <TableCell>{[l.city, l.region].filter(Boolean).join(' · ') || '–'}</TableCell>
                    <TableCell className="tabular-nums text-xs">{l.phone ?? '–'}</TableCell>
                    <TableCell>
                      {l.public ? <Badge tone="ok">{t('yes')}</Badge> : <Badge tone="navy">{t('no')}</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      {manage ? (
                        <span className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditing(l.id);
                              setForm({
                                name: l.name,
                                kind: l.kind,
                                address: l.address,
                                city: l.city ?? '',
                                region: l.region ?? '',
                                lat: l.lat,
                                lng: l.lng,
                                phone: l.phone ?? '',
                                hours: l.hours ?? {},
                                public: l.public,
                              });
                            }}
                            aria-label={t('editNamed', { name: l.name })}
                          >
                            {t('edit')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={act.busy}
                            onClick={() => void remove(l.id)}
                            aria-label={t('removeNamed', { name: l.name })}
                          >
                            {t('remove')}
                          </Button>
                        </span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Empty>{t('noPlaces')}</Empty>
          )}
        </Card>
      </div>
      {manage ? (
        <Card>
          <CardTitle>{editing ? t('editPlace') : t('addPlace')}</CardTitle>
          <form method="post" className="mt-3 grid gap-3 md:grid-cols-3" onSubmit={(e) => void save(e)}>
            <Field label={t('name')} htmlFor="pl-name">
              <Input
                id="pl-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                maxLength={120}
                required
              />
            </Field>
            <Field label={t('kindLabel')} htmlFor="pl-kind">
              <SelectField
                id="pl-kind"
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as Place['kind'] })}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`placeKind.${k}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('phone')} htmlFor="pl-phone">
              <Input
                id="pl-phone"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field label={t('address')} htmlFor="pl-address">
              <Input
                id="pl-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                maxLength={300}
                required
              />
            </Field>
            <Field label={t('city')} htmlFor="pl-city">
              <Input
                id="pl-city"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </Field>
            <Field label={t('region')} htmlFor="pl-region">
              <SelectField
                id="pl-region"
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
              >
                <option value="">–</option>
                {regions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </SelectField>
            </Field>
            <fieldset className="md:col-span-3">
              <legend className="mb-1 text-sm font-semibold">{t('openingHours')}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {DAYS.map((d) => (
                  <Field key={d} label={t(`day.${d}` as never)} htmlFor={`pl-h-${d}`}>
                    <Input
                      id={`pl-h-${d}`}
                      placeholder="08:00–18:00"
                      value={form.hours[d] ?? ''}
                      onChange={(e) => setForm({ ...form, hours: { ...form.hours, [d]: e.target.value } })}
                      maxLength={40}
                    />
                  </Field>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3 md:col-span-3">
              <Button
                type="button"
                variant="outline"
                disabled={act.busy || !form.address}
                onClick={() => void geocode()}
              >
                {t('findOnMap')}
              </Button>
              <span className="tabular-nums text-xs text-ink-soft">
                {form.lat !== null && form.lng !== null
                  ? `${form.lat.toFixed(4)}, ${form.lng.toFixed(4)}`
                  : t('noPosition')}
              </span>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.public}
                  onCheckedChange={(checked) => setForm({ ...form, public: checked === true })}
                />
                {t('showPublicly')}
              </label>
              <Button type="submit" disabled={act.busy}>
                {t('save')}
              </Button>
              {editing ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEditing(null);
                    setForm(blankPlace);
                  }}
                >
                  {t('cancel')}
                </Button>
              ) : null}
            </div>
          </form>
          <ActionResult error={act.error} />
        </Card>
      ) : null}
    </div>
  );
}

interface CampaignTarget {
  id: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  target: {
    regions: string[];
    cities: string[];
    locationId: string | null;
    radiusKm: number | null;
    languages: string[];
    contactsInArea: number;
  } | null;
}

/** Audience & Geo › Geo-Targeted Campaigns: where each campaign is aimed, and how many contacts live there. */
export function GeoTargetedCampaigns({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const cfg = useResource<MapConfig>('/geo/config');
  const res = useResource<CampaignTarget[]>('/geo/campaign-targets');
  const places = useResource<Place[]>('/geo/locations');
  const manage = can(me.roles, 'campaign:manage');
  const act = useAction();
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState({
    regions: [] as string[],
    cities: '',
    locationId: '',
    radiusKm: '',
    languages: ['fr', 'en'] as string[],
  });
  if (res.error) return <Failed error={res.error} />;
  if (!res.data || !cfg.data || !places.data) return <Loading as="split" />;
  const current = res.data.find((c) => c.id === sel) ?? null;
  const pick = (c: CampaignTarget) => {
    setSel(c.id);
    setForm({
      regions: c.target?.regions ?? [],
      cities: (c.target?.cities ?? []).join(', '),
      locationId: c.target?.locationId ?? '',
      radiusKm: c.target?.radiusKm ? String(c.target.radiusKm) : '',
      languages: c.target?.languages ?? ['fr', 'en'],
    });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    const body = {
      regions: form.regions,
      cities: form.cities
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      locationId: form.locationId || null,
      radiusKm: form.radiusKm ? Number(form.radiusKm) : null,
      languages: form.languages,
    };
    if (
      (await act.run(`/geo/campaign-targets/${current.id}`, { method: 'PUT', body }, t('targetSaved'))) !==
      null
    )
      void res.reload();
  };
  const toggle = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Card>
        <CardTitle>{t('campaigns')}</CardTitle>
        {res.data.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('campaign')}</TableHead>
                <TableHead>{t('area')}</TableHead>
                <TableHead className="text-right">{t('contactsInArea')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <b>{c.name}</b>
                    <span className="block text-xs text-ink-soft">
                      {f.day(c.startDate)} – {f.day(c.endDate)}
                    </span>
                  </TableCell>
                  <TableCell>
                    {c.target ? (
                      [...c.target.regions, ...c.target.cities].join(', ') || t('everywhere')
                    ) : (
                      <span className="text-ink-faint">{t('notTargeted')}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.target ? f.num(c.target.contactsInArea) : '–'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => pick(c)}
                      aria-label={t('setAreaFor', { name: c.name })}
                    >
                      {manage ? t('setArea') : t('view')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noCampaigns')}</Empty>
        )}
      </Card>
      <Card>
        <CardTitle>{current ? current.name : t('chooseCampaign')}</CardTitle>
        {current ? (
          <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void save(e)}>
            <fieldset disabled={!manage}>
              <legend className="mb-1 text-sm font-semibold">{t('regions')}</legend>
              <div className="grid grid-cols-2 gap-1 text-sm">
                {Object.keys(cfg.data.regions).map((r) => (
                  <label key={r} className="flex items-center gap-2">
                    <Checkbox
                      checked={form.regions.includes(r)}
                      onCheckedChange={() => setForm({ ...form, regions: toggle(form.regions, r) })}
                    />
                    {r}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={t('cities')} htmlFor="gt-cities" hint={t('citiesHint')}>
              <Input
                id="gt-cities"
                value={form.cities}
                onChange={(e) => setForm({ ...form, cities: e.target.value })}
                disabled={!manage}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('aroundPlace')} htmlFor="gt-loc">
                <SelectField
                  id="gt-loc"
                  value={form.locationId}
                  onChange={(e) => setForm({ ...form, locationId: e.target.value })}
                  disabled={!manage}
                >
                  <option value="">–</option>
                  {places.data.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('radiusKm')} htmlFor="gt-radius">
                <Input
                  id="gt-radius"
                  type="number"
                  min={1}
                  max={500}
                  value={form.radiusKm}
                  onChange={(e) => setForm({ ...form, radiusKm: e.target.value })}
                  disabled={!manage || !form.locationId}
                />
              </Field>
            </div>
            <fieldset disabled={!manage}>
              <legend className="mb-1 text-sm font-semibold">{t('languages')}</legend>
              <div className="flex gap-4 text-sm">
                {['fr', 'en'].map((l) => (
                  <label key={l} className="flex items-center gap-2">
                    <Checkbox
                      checked={form.languages.includes(l)}
                      onCheckedChange={() => setForm({ ...form, languages: toggle(form.languages, l) })}
                    />
                    {l === 'fr' ? 'Français' : 'English'}
                  </label>
                ))}
              </div>
            </fieldset>
            {manage ? (
              <div>
                <Button type="submit" disabled={act.busy}>
                  {t('save')}
                </Button>
              </div>
            ) : null}
            <ActionResult error={act.error} />
          </form>
        ) : (
          <p className="text-sm text-ink-soft">{t('chooseCampaignHelp')}</p>
        )}
      </Card>
    </div>
  );
}

interface Heat {
  days: number;
  regions: {
    region: string;
    capital: string;
    lat: number;
    lng: number;
    contacts: number;
    consented: number;
    smsDelivered: number;
    places: number;
  }[];
  contactsWithoutRegion: number;
  max: number;
}

/** Audience & Geo › Engagement Heatmap: aggregated counts by region (no individual is shown). */
export function EngagementHeatmap() {
  const t = useTranslations('grw');
  const f = useFmt();
  const [days, setDays] = useState('90');
  const res = useResource<Heat>(`/geo/heatmap?days=${days}`);
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="split" />;
  const h = res.data;
  const pins: Pin[] = h.regions
    .filter((r) => r.contacts > 0)
    .map((r) => ({
      id: r.region,
      label: r.region,
      lat: r.lat,
      lng: r.lng,
      size: 5 + (r.contacts / h.max) * 17,
      note: t('heatNote', { contacts: f.num(r.contacts), consented: f.num(r.consented) }),
    }));
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Label htmlFor="heat-days">{t('period')}</Label>
        <SelectField
          id="heat-days"
          className="h-9 w-auto"
          value={days}
          onChange={(e) => setDays(e.target.value)}
        >
          {['30', '90', '365'].map((d) => (
            <option key={d} value={d}>
              {t('lastDays', { n: d })}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card>
          <CardTitle>{t('contactsByRegion')}</CardTitle>
          <DrawnMap pins={pins} label={t('heatLabel')} />
          <p className="text-xs text-ink-faint">{t('aggregatedOnly')}</p>
        </Card>
        <Card>
          <CardTitle>{t('byRegion')}</CardTitle>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('region')}</TableHead>
                <TableHead className="text-right">{t('contacts')}</TableHead>
                <TableHead className="text-right">{t('smsConsent')}</TableHead>
                <TableHead className="text-right">{t('smsDelivered')}</TableHead>
                <TableHead className="text-right">{t('places')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...h.regions]
                .sort((a, b) => b.contacts - a.contacts)
                .map((r) => (
                  <TableRow key={r.region}>
                    <TableCell>
                      {r.region} <span className="text-xs text-ink-faint">({r.capital})</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(r.contacts)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(r.consented)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(r.smsDelivered)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(r.places)}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
          {h.contactsWithoutRegion ? (
            <p className="mt-2 text-xs text-ink-soft">
              {t('noRegionCount', { n: f.num(h.contactsWithoutRegion) })}
            </p>
          ) : null}
        </Card>
      </div>
    </div>
  );
}

interface List {
  id: string;
  name: string;
  members: number;
  smsConsented: number;
  whatsappConsented: number;
}
interface Member {
  id: string;
  name: string | null;
  phone: string | null;
  locale: string;
  region: string | null;
  sms: 'none' | 'granted' | 'opted_out';
  whatsapp: 'none' | 'granted' | 'opted_out';
  consentSource: string | null;
  consentAt: string | null;
}
interface Quote {
  segments: number;
  remaining: number;
  tooLong: boolean;
  members: number;
  eligible: number;
  skipped: number;
  credits: number;
  balance: number;
  quietUntil: string | null;
  sandbox: boolean;
}
interface Broadcast {
  id: string;
  listName: string | null;
  body: string;
  status: string;
  counts: Record<string, number>;
  credits: number;
  scheduledFor: string | null;
  createdAt: string;
}

const smsTone = (s: string) => (s === 'granted' ? 'ok' : s === 'opted_out' ? 'bad' : 'navy');

/** Audience & Geo › Contact Lists: consented contacts and SMS broadcasts. */
export function ContactLists({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const lists = useResource<List[]>('/contacts/lists');
  const [chosenList, setListId] = useState<string | null>(null);
  const listId = chosenList ?? lists.data?.[0]?.id ?? null;
  const members = useResource<Member[]>(listId ? `/contacts/lists/${listId}/members` : null);
  const casts = useResource<Broadcast[]>('/sms/broadcasts');
  const manage = can(me.roles, 'contact:manage');
  const act = useAction();
  const [newList, setNewList] = useState('');
  const [c, setC] = useState({
    name: '',
    phone: '',
    locale: 'fr',
    region: '',
    source: '',
    note: '',
    bySms: true,
    byWa: false,
  });
  const [sms, setSms] = useState({ body: '', locale: 'fr', when: '' });
  const [quote, setQuote] = useState<Quote | null>(null);
  if (lists.error) return <Failed error={lists.error} />;
  if (!lists.data) return <Loading as="split" />;
  const list = lists.data.find((l) => l.id === listId) ?? null;
  const reloadAll = () => {
    void lists.reload();
    void members.reload();
  };
  const createList = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await act.run<{ id: string }>(
      '/contacts/lists',
      { method: 'POST', body: { name: newList } },
      t('listCreated'),
    );
    if (r) {
      setNewList('');
      setListId(r.id);
      void lists.reload();
    }
  };
  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const consent = c.source ? { source: c.source, note: c.note || undefined } : undefined;
    const body = {
      name: c.name || undefined,
      phone: c.phone,
      locale: c.locale,
      region: c.region || undefined,
      listId: listId ?? undefined,
      smsConsent: c.bySms ? consent : undefined,
      whatsappConsent: c.byWa ? consent : undefined,
    };
    if (await act.run('/contacts', { method: 'POST', body }, t('contactSaved'))) {
      setC({ ...c, byWa: false, name: '', phone: '', region: '', source: '', note: '' });
      reloadAll();
    }
  };
  const optOut = async (id: string, channel: 'sms' | 'whatsapp') => {
    if ((await act.run(`/contacts/${id}/${channel}-opt-out`, { method: 'POST' }, t('optedOut'))) !== null)
      reloadAll();
  };
  const getQuote = async () => {
    if (!listId) return;
    const q = await act.run<Quote>('/sms/quote', {
      method: 'POST',
      body: { listId, body: sms.body, locale: sms.locale },
    });
    if (q) setQuote(q);
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listId) return;
    const body = {
      listId,
      body: sms.body,
      locale: sms.locale,
      ...(sms.when ? { scheduledFor: new Date(sms.when).toISOString() } : {}),
    };
    if (await act.run('/sms/broadcasts', { method: 'POST', body }, t('broadcastQueued'))) {
      setSms({ ...sms, body: '', when: '' });
      setQuote(null);
      void casts.reload();
    }
  };
  const cancel = async (id: string) => {
    if ((await act.run(`/sms/broadcasts/${id}/cancel`, { method: 'POST' }, t('broadcastCancelled'))) !== null)
      void casts.reload();
  };
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card>
          <CardTitle>{t('lists')}</CardTitle>
          <ul className="mt-2 flex flex-col gap-1">
            {lists.data.map((l) => (
              <li key={l.id}>
                <Button
                  variant="ghost"
                  onClick={() => setListId(l.id)}
                  aria-current={l.id === listId ? 'true' : undefined}
                  className={`h-auto w-full justify-between px-2 py-1.5 text-left whitespace-normal ${l.id === listId ? 'font-semibold text-foreground' : ''}`}
                >
                  <span>{l.name}</span>
                  <span className="tabular-nums text-xs text-ink-soft">
                    {t('listCounts', { members: f.num(l.members), consented: f.num(l.smsConsented) })}
                    {' · '}
                    {t('waConsented', { n: f.num(l.whatsappConsented) })}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          {manage ? (
            <form method="post" className="mt-3 flex items-end gap-2" onSubmit={(e) => void createList(e)}>
              <Field label={t('newList')} htmlFor="cl-new">
                <Input
                  id="cl-new"
                  value={newList}
                  onChange={(e) => setNewList(e.target.value)}
                  maxLength={120}
                  required
                />
              </Field>
              <Button className="ml-auto" type="submit" variant="outline" disabled={act.busy}>
                {t('create')}
              </Button>
            </form>
          ) : null}
        </Card>
        <Card>
          <CardTitle>{list ? list.name : t('members')}</CardTitle>
          {members.error ? (
            <Failed error={members.error} />
          ) : !members.data ? (
            listId ? (
              <Loading as="table" />
            ) : (
              <Empty>{t('noLists')}</Empty>
            )
          ) : members.data.length ? (
            <div className="max-h-96 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('name')}</TableHead>
                    <TableHead>{t('phone')}</TableHead>
                    <TableHead>{t('region')}</TableHead>
                    <TableHead>{t('sms')}</TableHead>
                    <TableHead>WhatsApp</TableHead>
                    <TableHead>{t('consentSource')}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t('actions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.data.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{m.name ?? '–'}</TableCell>
                      <TableCell className="tabular-nums text-xs">{m.phone ?? '–'}</TableCell>
                      <TableCell>{m.region ?? '–'}</TableCell>
                      <TableCell>
                        <StatusBadge status={`sms_${m.sms}`} tone={smsTone(m.sms)} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={`sms_${m.whatsapp}`} tone={smsTone(m.whatsapp)} />
                      </TableCell>
                      <TableCell className="text-xs">
                        {m.consentSource ?? '–'}
                        {m.consentAt ? (
                          <span className="block text-ink-faint">{f.day(m.consentAt)}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        {manage && m.sms === 'granted' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={act.busy}
                            onClick={() => void optOut(m.id, 'sms')}
                            aria-label={t('optOutNamed', { name: m.name ?? m.phone ?? '' })}
                          >
                            {t('optOutSms')}
                          </Button>
                        ) : null}
                        {manage && m.whatsapp === 'granted' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={act.busy}
                            onClick={() => void optOut(m.id, 'whatsapp')}
                            aria-label={t('whatsappOptOutNamed', { name: m.name ?? m.phone ?? '' })}
                          >
                            {t('optOutWhatsapp')}
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <Empty>{t('noMembers')}</Empty>
          )}
        </Card>
      </div>
      {manage ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle>{t('addContact')}</CardTitle>
            <p className="text-xs text-ink-soft">{t('consentLaw')}</p>
            <form
              method="post"
              className="mt-2 grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => void addContact(e)}
            >
              <Field label={t('name')} htmlFor="ct-name">
                <Input
                  id="ct-name"
                  value={c.name}
                  onChange={(e) => setC({ ...c, name: e.target.value })}
                  maxLength={120}
                />
              </Field>
              <Field label={t('phone')} htmlFor="ct-phone" hint={t('phoneHint')}>
                <Input
                  id="ct-phone"
                  inputMode="tel"
                  value={c.phone}
                  onChange={(e) => setC({ ...c, phone: e.target.value })}
                  required
                />
              </Field>
              <Field label={t('language')} htmlFor="ct-locale">
                <SelectField
                  id="ct-locale"
                  value={c.locale}
                  onChange={(e) => setC({ ...c, locale: e.target.value })}
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </SelectField>
              </Field>
              <Field label={t('region')} htmlFor="ct-region">
                <Input
                  id="ct-region"
                  value={c.region}
                  onChange={(e) => setC({ ...c, region: e.target.value })}
                  maxLength={40}
                />
              </Field>
              <Field label={t('consentSource')} htmlFor="ct-source" hint={t('consentSourceHint')}>
                <Input
                  id="ct-source"
                  value={c.source}
                  onChange={(e) => setC({ ...c, source: e.target.value })}
                  maxLength={80}
                  required={c.byWa}
                />
              </Field>
              <Field label={t('consentNote')} htmlFor="ct-note">
                <Input
                  id="ct-note"
                  value={c.note}
                  onChange={(e) => setC({ ...c, note: e.target.value })}
                  maxLength={300}
                />
              </Field>
              <fieldset className="flex items-center gap-4 text-sm sm:col-span-2">
                <legend className="mb-1 text-sm font-medium">{t('consentFor')}</legend>
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={c.bySms}
                    onCheckedChange={(checked) => setC({ ...c, bySms: checked === true })}
                  />
                  {t('sms')}
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={c.byWa}
                    onCheckedChange={(checked) => setC({ ...c, byWa: checked === true })}
                  />
                  WhatsApp
                </label>
              </fieldset>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={act.busy || !listId}>
                  {t('saveContact')}
                </Button>
              </div>
            </form>
          </Card>
          <Card>
            <CardTitle>{t('sendSms')}</CardTitle>
            <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void send(e)}>
              <Field label={t('message')} htmlFor="sms-body" hint={t('smsHint')}>
                <Textarea
                  id="sms-body"
                  className="min-h-24 bg-card"
                  value={sms.body}
                  maxLength={918}
                  onChange={(e) => {
                    setSms({ ...sms, body: e.target.value });
                    setQuote(null);
                  }}
                  required
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('language')} htmlFor="sms-locale" hint={t('optOutLine')}>
                  <SelectField
                    id="sms-locale"
                    value={sms.locale}
                    onChange={(e) => {
                      setSms({ ...sms, locale: e.target.value });
                      setQuote(null);
                    }}
                  >
                    <option value="fr">Français (ARRET)</option>
                    <option value="en">English (STOP)</option>
                  </SelectField>
                </Field>
                <Field label={t('sendLater')} htmlFor="sms-when">
                  <Input
                    id="sms-when"
                    type="datetime-local"
                    value={sms.when}
                    onChange={(e) => setSms({ ...sms, when: e.target.value })}
                  />
                </Field>
              </div>
              {quote ? (
                <Card as="div" variant="item">
                  <SandboxBanner show={quote.sandbox} kind="sms" />
                  <p className="mt-1">
                    {t('quoteLine', {
                      eligible: f.num(quote.eligible),
                      members: f.num(quote.members),
                      segments: quote.segments,
                      credits: f.num(quote.credits),
                      balance: f.num(quote.balance),
                    })}
                  </p>
                  {quote.skipped ? (
                    <p className="text-xs text-ink-soft">{t('quoteSkipped', { n: f.num(quote.skipped) })}</p>
                  ) : null}
                  {quote.quietUntil ? (
                    <Alert tone="warn">{t('quietHours', { at: f.day(quote.quietUntil) })}</Alert>
                  ) : null}
                  {quote.tooLong ? <Alert tone="bad">{t('tooLong')}</Alert> : null}
                  {quote.credits > quote.balance ? <Alert tone="bad">{t('notEnoughCredits')}</Alert> : null}
                </Card>
              ) : null}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={act.busy || !sms.body || !listId}
                  onClick={() => void getQuote()}
                >
                  {t('checkCost')}
                </Button>
                <Button
                  type="submit"
                  disabled={
                    act.busy || !quote || quote.tooLong || quote.credits > quote.balance || !quote.eligible
                  }
                >
                  {t('send')}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}
      <ActionResult error={act.error} />
      <Card>
        <CardTitle>{t('broadcasts')}</CardTitle>
        {casts.error ? (
          <Failed error={casts.error} />
        ) : !casts.data ? (
          <Loading as="table" />
        ) : casts.data.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('list')}</TableHead>
                <TableHead>{t('message')}</TableHead>
                <TableHead>{t('statusLabel')}</TableHead>
                <TableHead className="text-right">{t('delivered')}</TableHead>
                <TableHead className="text-right">{t('creditsLabel')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {casts.data.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>{f.day(b.scheduledFor ?? b.createdAt)}</TableCell>
                  <TableCell>{b.listName ?? '–'}</TableCell>
                  <TableCell className="max-w-[20rem] truncate" title={b.body}>
                    {b.body}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={b.status}
                      tone={
                        b.status === 'done'
                          ? 'ok'
                          : b.status === 'failed' || b.status === 'cancelled'
                            ? 'bad'
                            : 'warn'
                      }
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.num(b.counts.delivered ?? 0)} /{' '}
                    {f.num((b.counts.eligible ?? 0) || (b.counts.total ?? 0))}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(b.credits)}</TableCell>
                  <TableCell className="text-right">
                    {manage && ['queued', 'sending'].includes(b.status) ? (
                      <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => void cancel(b.id)}>
                        {t('cancel')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noBroadcasts')}</Empty>
        )}
      </Card>
    </div>
  );
}
