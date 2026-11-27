// PROTOTYPE — throwaway look test (see ./leafos.ts): her skin's colour, and how much of the lips' paint lies under each vertex of Leafos's face
// (0 skin … 1 lip), by the OBJ's vertex index, and the lips' colour. Read once from her texture (Tex_0020): at each face
// corner, the texels round its uv, scored by redness ((r − g − 35) / 70, clamped), averaged over the corners at the
// vertex. Kept as data so the bare copy's one surface can be coloured without reading the texture (the builder runs in
// the browser too, where there's no PNG decoder to hand).
/** every skin texel of Tex_0020 is this one colour; only the lips are painted */
export const SKIN = '#ffe4c0'
export const LIP = '#c5322c'

export const LIP_WEIGHT: Record<number, number> = {
  4599: 0.67, 4600: 0.89, 4601: 0.22, 4602: 0.23, 4603: 0.42, 4604: 0.85, 4605: 0.17, 4606: 0.8, 4650: 0.1,
  4655: 0.36, 4659: 0.2, 4661: 0.17, 4665: 0.76, 4666: 0.7, 4667: 0.53, 4668: 0.39, 4676: 0.89, 4705: 0.47,
  4706: 0.77, 4707: 0.55, 4710: 0.67, 4712: 0.25, 4713: 0.78, 4714: 0.62, 4723: 0.36, 4724: 0.71, 4725: 0.66,
  4726: 0.68, 4727: 0.7, 4728: 0.13, 4729: 0.84, 4730: 0.59, 4731: 0.84, 4732: 0.73, 4733: 0.83, 4734: 0.84,
  4821: 0.33, 4824: 0.67, 4825: 0.33, 4828: 0.33, 4830: 0.67, 4831: 0.33, 4837: 0.5, 4838: 0.5, 4839: 0.67,
  4882: 0.67, 4883: 0.4, 4887: 0.33, 4892: 0.4, 4895: 0.4, 4896: 0.39, 4898: 0.67, 4902: 0.49, 4903: 1, 4905: 0.6,
  4906: 1, 4907: 1, 4908: 0.67, 4909: 0.4, 4910: 0.62, 4911: 0.4, 4912: 0.88, 4913: 0.71, 4914: 0.33, 4915: 0.83,
  4916: 0.8, 4917: 0.75, 4918: 0.5, 4927: 0.85, 4930: 1, 4931: 1, 4932: 0.95, 4933: 0.95, 4934: 1, 4935: 1, 4936: 1,
  4937: 1, 4938: 1, 4939: 0.92, 4940: 1, 4941: 1, 4942: 0.83, 4944: 0.75, 4945: 0.88, 4947: 0.5, 4948: 0.67,
  4949: 0.5, 4950: 1, 4951: 0.5, 4956: 0.5, 4957: 1, 4974: 0.5, 4976: 0.71, 4977: 0.81, 4978: 0.33, 4979: 0.5,
}
