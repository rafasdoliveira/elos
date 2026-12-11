// "11222333000181" vira "11.222.333/0001-81"; o CNPJ alfanumérico segue a mesma máscara
export function cnpjComMascara(cnpj: string): string {
  return cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5')
}
