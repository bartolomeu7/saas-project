import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { etaText, formatAddress, weekRows } from "../../src/lib/catalog/hours.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261229000000_catalog_store_info.sql");
const down = read("supabase/rollback/20261229000000_catalog_store_info.down.sql");

describe("Sobre a loja: textos", () => {
  it("endereço completo, sem campo vazio sobrando", () => {
    const full = { street: "Rua das Flores", number: "10", complement: "Sala 2", neighborhood: "Centro", city: "Campinas", state: "SP" };
    assert.equal(formatAddress(full), "Rua das Flores, 10 - Sala 2 · Centro · Campinas/SP");
    assert.equal(formatAddress({ ...full, number: null, complement: "", neighborhood: null, state: null }), "Rua das Flores · Campinas");
    assert.equal(formatAddress({ street: "Av. Brasil", number: "S/N", complement: null, neighborhood: "", city: "Sorocaba", state: "SP" }), "Av. Brasil, S/N · Sorocaba/SP");
  });

  it("tempo estimado: faixa, igual e ausente", () => {
    assert.equal(etaText({ min: 30, max: 45 }), "30–45 min");
    assert.equal(etaText({ min: 40, max: 40 }), "40 min");
    assert.equal(etaText(null), null);
    assert.equal(etaText(undefined), null);
  });

  it("semana: segunda a domingo, marca só o dia de hoje, dia sem horário vira Fechado", () => {
    const hours = [null, { open: "08:00", close: "18:00" }, { open: "08:00", close: "18:00" }, null, null, { open: "18:00", close: "02:00" }, { open: "09:00", close: "13:00" }];
    const rows = weekRows(hours, 5);
    assert.deepEqual(rows.map((row) => row.name), ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]);
    assert.deepEqual(rows.filter((row) => row.today).map((row) => row.name), ["sexta"]);
    assert.equal(rows[0].text, "08:00 – 18:00");
    assert.equal(rows[3].text, "Fechado");
    assert.equal(rows[4].text, "18:00 – 02:00", "vira a madrugada: mostra como foi cadastrado");
    assert.equal(rows[6].text, "Fechado", "domingo (0) por último");
    assert.equal(weekRows(hours, 0).find((row) => row.today).name, "domingo");
  });
});

describe("Sobre a loja: migration", () => {
  it("colunas novas: tempo com os dois juntos ou nenhum, endereço desligado por padrão", () => {
    assert.match(sql, /add column eta_min smallint,\s+add column eta_max smallint,\s+add column show_address boolean not null default false/);
    // os dois preenchidos é parte da regra: com um só, o between daria "nulo" e passaria
    assert.match(sql, /check \(\(eta_min is null and eta_max is null\) or \(eta_min is not null and eta_max is not null and eta_min between 1 and 600 and eta_max between eta_min and 600\)\)/);
  });

  it("a vitrine devolve tempo, o endereço só se a loja mandou e o dia de hoje; nunca telefone ou documento", () => {
    const info = sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.public_catalog_info"), sql.indexOf("create or replace function public.save_catalog_settings"));
    assert.match(info, /'eta', case when v_set\.eta_min is null then null/);
    assert.match(info, /case when v_set\.show_address and btrim\(coalesce\(v_company\.address, ''\)\) <> ''/);
    assert.match(info, /'today', extract\(dow from now\(\) at time zone 'America\/Sao_Paulo'\)/);
    const address = info.slice(info.indexOf("'address'"), info.indexOf("'today'"));
    for (const secret of ["phone", "document", "email", "whatsapp", "legal_name"]) assert.ok(!address.includes(secret), secret);
    // o que a 2A já devolvia continua
    for (const key of ["'hours'", "'hours_state'", "'accept_when_closed'", "'min_order'", "'payments'", "'style'", "'addons'"]) assert.ok(info.includes(key), key);
  });

  it("salvar valida tempo e só deixa mostrar o endereço com rua e cidade cadastradas; não troca a assinatura", () => {
    const save = sql.slice(sql.indexOf("create or replace function public.save_catalog_settings"));
    assert.match(save, /p_store jsonb default null/);
    assert.match(save, /\^\[0-9\]\{1,3\}\$/);
    assert.match(save, /between \(v_eta ->> 'min'\)::integer and 600/);
    assert.match(save, /btrim\(coalesce\(c\.address, ''\)\) <> '' and btrim\(coalesce\(c\.city, ''\)\) <> ''/);
    assert.match(save, /eta_min = case when p_store \? 'eta' then v_eta_min else s\.eta_min end/);
    assert.match(save, /show_address = case when p_store \? 'show_address' then v_show else s\.show_address end/);
    assert.doesNotMatch(sql, /drop function|create function/i, "mesma assinatura: nada de versão nova da função");
    assert.match(sql, /\bbegin;[\s\S]*commit;\s*$/);
  });

  it("o rollback devolve as funções da 2A e tira só as colunas novas", () => {
    assert.match(down, /alter table public\.catalog_settings drop constraint catalog_settings_eta_check, drop column eta_min, drop column eta_max, drop column show_address;/);
    assert.match(down, /create or replace function public\.save_catalog_settings\(/);
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.public_catalog_info/);
    assert.doesNotMatch(down.slice(0, down.indexOf("alter table")), /eta_min|show_address|'eta'|'today'/, "as funções de volta não conhecem o novo");
    assert.match(down, /'payments'/, "volta com o que a 2A tinha");
    assert.doesNotMatch(down, /drop table|truncate|delete from public\.catalog_orders|drop column (hours|min_order|payment_methods|accept_when_closed)/i, "só as colunas da 2B saem");
  });
});

describe("Sobre a loja: ligação no app", () => {
  it("a ação confere o tempo e manda eta e show_address no p_store", () => {
    const action = read("src/lib/catalog/staff-actions.ts");
    for (const field of ['formData.get("etaMin")', 'formData.get("etaMax")', 'formData.get("showAddress")']) assert.ok(action.includes(field), field);
    assert.match(action, /payment_methods: payments, eta, show_address: text\(formData\.get\("showAddress"\)\) === "on" \}/);
    assert.match(action, /min < 1 \|\| max < min \|\| max > 600/);
    assert.match(action, /if \(rawMinEta \|\| rawMaxEta\)/, "vazio nos dois = sem tempo");
  });

  it("o formulário tem os campos que a ação lê e trava o endereço sem cadastro", () => {
    const form = read("src/components/catalog/catalog-settings-form.tsx");
    for (const field of ['name="etaMin"', 'name="etaMax"', 'name="showAddress"']) assert.ok(form.includes(field), field);
    assert.match(form, /disabled=\{!companyAddress\}/);
    assert.match(form, /defaultChecked=\{values\.show_address && Boolean\(companyAddress\)\}/);
    const page = read("src/app/(app)/app/configuracoes/catalogo/page.tsx");
    assert.match(page, /company\.address\?\.trim\(\) && company\.city\?\.trim\(\)/);
    assert.match(page, /show_address: settings\?\.show_address \?\? false/);
  });

  it("a loja mostra tempo, endereço e os horários da semana só quando existem", () => {
    const page = read("src/app/(public)/loja/[slug]/page.tsx");
    assert.match(page, /const eta = etaText\(info\.eta\);\s+if \(eta\) rows\.push\(\["Tempo estimado", eta\]\)/);
    assert.match(page, /info\.address \? formatAddress\(info\.address\) : info\.company\.city/);
    assert.match(page, /\{info\.hours \? \(\s+<details/);
    assert.match(page, /weekRows\(info\.hours, info\.today\)/);
  });

  it("os tipos do banco conhecem as colunas novas", () => {
    const types = read("src/types/supabase.ts");
    assert.equal([...types.matchAll(/show_address\??: boolean/g)].length, 3, "Row, Insert e Update");
    assert.equal([...types.matchAll(/eta_min\??: number \| null/g)].length, 3);
    const queries = read("src/lib/catalog/queries.ts");
    assert.match(queries, /payment_methods,eta_min,eta_max,show_address,updated_at/);
  });
});
