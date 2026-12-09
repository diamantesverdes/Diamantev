// ---------- Intercambios (trueque) ----------
const INT_ESTADOS = {
  cuarentena: { label: 'En cuarentena / adaptación', corto: 'En cuarentena', icon: '🌱', color: '#b06a00', bg: '#FFF1DC' },
  establecida: { label: 'Establecida / incorporada', corto: 'Establecida', icon: '✅', color: '#2E6B47', bg: '#E3F4E1' },
  baja: { label: 'Baja / no viable', corto: 'Baja', icon: '🥀', color: '#8a3b3b', bg: '#F2E0E0' },
}

const folioInt = i => `INT-${String(i.id).padStart(3, '0')}`

const INT_SQL = `create table if not exists intercambios (
  id bigint generated always as identity primary key,
  fecha date not null default current_date,
  contacto text,
  nota text,
  created_at timestamptz not null default now()
);
create table if not exists intercambio_items (
  id bigint generated always as identity primary key,
  intercambio_id bigint not null references intercambios(id) on delete cascade,
  direccion text not null check (direccion in ('entregado','recibido')),
  plant_id text,
  plant_name text not null,
  quantity integer not null default 1 check (quantity > 0),
  estado text check (estado in ('cuarentena','establecida','baja')),
  estado_fecha timestamptz,
  created_at timestamptz not null default now()
);
alter table intercambios enable row level security;
alter table intercambio_items enable row level security;
create policy "admin todo" on intercambios for all to authenticated using (true) with check (true);
create policy "admin todo" on intercambio_items for all to authenticated using (true) with check (true);`

export { INT_ESTADOS, folioInt, INT_SQL }
