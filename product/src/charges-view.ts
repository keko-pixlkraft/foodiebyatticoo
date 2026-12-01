import type {ChargeSettings,selectionEstimate} from './prototype.js';
type Estimate=ReturnType<typeof selectionEstimate>;
type Language='en'|'de'|'es';
type Escape=(value:unknown)=>string;
const copy={
 en:{subtotal:'Food & drinks',included:'Sales tax included',tax:'Estimated sales tax',chargeTax:'Tax on service charge',total:'Estimated total',defaultLabel:'Automatic gratuity',base:'Applies to pre-tax food & drinks.',added:'Added',menuIncluded:'Menu prices include',salesTax:'sales tax',onCharge:'Sales tax also applies to the mandatory charge.'},
 de:{subtotal:'Speisen & Getränke',included:'Enthaltene Umsatzsteuer',tax:'Geschätzte Umsatzsteuer',chargeTax:'Steuer auf Servicezuschlag',total:'Geschätzte Summe',defaultLabel:'Automatischer Servicezuschlag',base:'Gilt für Speisen & Getränke vor Steuern.',added:'Zusätzlich',menuIncluded:'Menüpreise enthalten',salesTax:'Umsatzsteuer',onCharge:'Auch der Pflichtzuschlag wird besteuert.'},
 es:{subtotal:'Comida y bebida',included:'Impuesto incluido',tax:'Impuesto estimado',chargeTax:'Impuesto sobre el cargo',total:'Total estimado',defaultLabel:'Cargo de servicio automático',base:'Se calcula sobre comida y bebida antes de impuestos.',added:'Se añade',menuIncluded:'Los precios incluyen',salesTax:'de impuesto',onCharge:'El cargo obligatorio también está sujeto a impuesto.'},
} as const;
const percent=(ratePpm:number,language:Language)=>new Intl.NumberFormat(language,{maximumFractionDigits:4}).format(ratePpm/10000)+'%';
const chargeLabel=(settings:ChargeSettings,language:Language)=>settings.serviceCharge.label==='Automatic gratuity'?copy[language].defaultLabel:settings.serviceCharge.label;
export function chargeExplanation(settings:ChargeSettings,language:Language):string{
 const c=copy[language],tax=settings.salesTax,service=settings.serviceCharge,parts:string[]=[],additions:string[]=[];
 if(tax.enabled&&tax.inclusive)parts.push(`${c.menuIncluded} ${percent(tax.ratePpm,language)} ${c.salesTax}.`);
 if(tax.enabled&&!tax.inclusive)additions.push(`${percent(tax.ratePpm,language)} ${c.salesTax}`);
 if(service.enabled)additions.push(`${percent(service.ratePpm,language)} ${chargeLabel(settings,language)}`);
 if(additions.length)parts.push(`${{en:'Adds',de:'Zusätzlich',es:'Se añade'}[language]} ${additions.join({en:' and ',de:' und ',es:' y '}[language])}.`);
 if(service.enabled)parts.push(c.base);
 if(tax.enabled&&service.enabled&&service.taxTreatment==='taxable')parts.push(c.onCharge);
 return parts.join(' ');
}
export function renderChargeDisclosure(settings:ChargeSettings,language:Language,e:Escape):string{
 const c=copy[language],tax=settings.salesTax,service=settings.serviceCharge,parts:string[]=[];
 if(service.enabled)parts.push(`${percent(service.ratePpm,language)} ${chargeLabel(settings,language)}. ${c.base}`);
 if(tax.enabled)parts.push(`${tax.inclusive?c.menuIncluded:c.added}: ${percent(tax.ratePpm,language)} ${c.salesTax}.`);
 return parts.length?`<p class="guest-charge-notice">${e(parts.join(' '))}</p>`:'';
}
export function renderChargeBreakdown(estimate:Estimate,settings:ChargeSettings,language:Language,currency:string,e:Escape):string{
 const c=copy[language],tax=settings.salesTax,service=settings.serviceCharge;
 const formatter=new Intl.NumberFormat(language,{style:'currency',currency});
 const row=(label:string,value:number,className='')=>`<div class="${className}"><dt>${e(label)}</dt><dd class="money">${e(formatter.format(value/estimate.scale))}</dd></div>`;
 return `<dl class="charge-breakdown">${row(c.subtotal,estimate.subtotalMinor)}
 ${tax.enabled?row(`${tax.inclusive?c.included:c.tax} (${percent(tax.ratePpm,language)})`,tax.inclusive?estimate.includedTaxMinor:estimate.taxMinor,tax.inclusive?'is-included':''):''}
 ${service.enabled?row(`${chargeLabel(settings,language)} (${percent(service.ratePpm,language)})`,estimate.serviceChargeMinor):''}
 ${tax.enabled&&tax.inclusive&&service.enabled&&service.taxTreatment==='taxable'?row(`${c.chargeTax} (${percent(tax.ratePpm,language)})`,estimate.serviceTaxMinor):''}
 ${row(c.total,estimate.totalMinor,'estimate-total')}</dl>${chargeExplanation(settings,language)?`<p class="charge-explanation">${e(chargeExplanation(settings,language))}</p>`:''}`;
}
export function renderChargeSettings(settings:ChargeSettings,e:Escape,glyph:string,check:string):string{
 const tax=settings.salesTax,service=settings.serviceCharge;
 return `<section class="panel charge-settings"><div class="settings-card-heading">${glyph}<div><h2>Taxes & Gratuity</h2><p>A transparent estimate, configured by your restaurant.</p></div></div>
 <form id="charge-settings-form"><div class="charge-settings-grid">
  <fieldset><legend>Sales tax</legend><label class="charge-enable"><span>Apply sales tax</span><input type="checkbox" role="switch" name="taxEnabled" ${tax.enabled?'checked':''}></label>
   <label class="form-field">Sales tax percentage<span class="percentage-field"><input name="taxRate" type="number" min="0" max="100" step="0.0001" required inputmode="decimal" value="${tax.ratePpm/10000}"><span>%</span></span></label>
   <label class="form-field">Menu prices<select name="taxMode"><option value="exclusive" ${tax.inclusive?'':'selected'}>Exclude sales tax</option><option value="inclusive" ${tax.inclusive?'selected':''}>Include sales tax</option></select></label>
   <p class="settings-hint">Use the restaurant’s applicable rate. Included tax is extracted and never added twice.</p>
  </fieldset>
  <fieldset><legend>Automatic gratuity / service charge</legend><label class="charge-enable"><span>Apply mandatory charge</span><input type="checkbox" role="switch" name="serviceEnabled" ${service.enabled?'checked':''}></label>
   <div class="charge-field-pair"><label class="form-field">Percentage<span class="percentage-field"><input name="serviceRate" type="number" min="0" max="100" step="0.0001" required inputmode="decimal" value="${service.ratePpm/10000}"><span>%</span></span></label><label class="form-field">Guest-facing label<input name="serviceLabel" required maxlength="48" value="${e(service.label)}"></label></div>
   <label class="form-field">Tax treatment of the mandatory charge<select name="serviceTax"><option value="">Choose tax treatment</option><option value="taxable" ${service.taxTreatment==='taxable'?'selected':''}>Subject to configured sales tax</option><option value="exempt" ${service.taxTreatment==='exempt'?'selected':''}>Exempt from sales tax</option></select></label>
   <p class="settings-hint">Calculated from the pre-tax food & drinks amount. This mandatory service charge is distinct from a voluntary tip.</p>
   <label class="charge-approval"><input type="checkbox" name="serviceApproved" ${service.approved?'checked':''}> I confirm the restaurant’s charge policy and applicable tax treatment.</label>
  </fieldset>
 </div><p class="settings-hint">The restaurant must approve the settings before production use. Amounts round to the nearest cent, half up, per calculation line. Percentages support four decimal places.</p>
 <p id="charge-settings-error" class="charge-error" role="alert" hidden></p><p id="charge-settings-status" class="charge-saved" role="status"></p><button class="primary-btn" type="submit">${check} Save taxes & gratuity</button></form></section>`;
}
