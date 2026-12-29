# Turno Duplo 2 no Google Apps Script

O app roda na sua conta Google pessoal. Os dados ficam numa planilha sua e os lançamentos do Organizze são buscados sozinhos, todo dia às 6h.

Arquivos desta pasta:

- `Code.gs`: a parte que roda no Google. Grava na planilha e busca no Organizze.
- `Index.html`: a página do app.

## Instalação (uma vez só, uns 10 minutos)

Faça tudo logado na sua **conta Google pessoal**.

### 1. Criar a planilha
1. Abra **sheets.new** no navegador do computador.
2. Dê o nome **Turno Duplo** para a planilha.

### 2. Colar o código
1. Na planilha, abra **Extensões → Apps Script**.
2. No arquivo **Código.gs**, apague tudo e cole o conteúdo de `Code.gs`.
3. Ao lado de "Arquivos", clique em **+ → HTML** e dê o nome **Index**, sem ".html".
4. Apague o conteúdo e cole o de `Index.html`.
5. Clique no ícone de disquete para salvar.

### 3. Fuso horário e token
1. Clique na engrenagem (**Configurações do projeto**).
2. Em **Fuso horário**, escolha **(GMT-03:00) Horário de Brasília – São Paulo**. Sem isso, as datas e o horário da busca diária saem errados.
3. Em **Propriedades do script**, clique em **Adicionar propriedade do script** e crie:

| Propriedade | Valor |
|---|---|
| `ORGANIZZE_EMAIL` | seu e-mail de login do Organizze |
| `ORGANIZZE_TOKEN` | o token gerado no Organizze (Configurações → API) |
| `ORGANIZZE_CONTAS` | ID da conta (obrigatório). Se não souber, deixe sem e toque em "Atualizar agora": o erro lista as contas com os IDs |
| `ORGANIZZE_CARTOES` | ID do cartão (opcional). Sem ele, cartões não entram; o erro de ID errado lista os cartões |
| `ORGANIZZE_CATEGORIA_GANHO` | `EAR`. Opcional: esse já é o padrão |
| `ORGANIZZE_CATEGORIA_GASTO` | `carro`. Opcional: esse já é o padrão |

Na v1, entra no app só o que estiver na conta ou no cartão configurados **e** numa destas categorias: **EAR** (ganho) ou **carro** (gasto). As tags `uber`, `99`, `indrive` e `particular` servem só para separar o ganho por app. Ganho sem tag aparece como "Sem tag". Compra parcelada entra parcela por parcela, cada uma no mês dela, com "(1/6)" na descrição.

4. Clique em **Salvar propriedades do script**.

Para usar mais de uma conta ou cartão, separe os IDs com vírgula. O token é segredo: ele fica só nas Propriedades do script, nunca no código nem no repositório.

### 4. Primeira execução
1. Volte para o editor (ícone `< >`).
2. No topo, escolha a função **configurar** e clique em **Executar**.
3. O Google pede autorização. Clique em **Revisar permissões** e escolha a sua conta.
   - Pode aparecer **"O Google não verificou este app"**. É o aviso padrão para scripts pessoais. Clique em **Avançado → Acessar Turno Duplo (não seguro)** e depois em **Permitir**.
4. No registro de execução deve aparecer **"Pronto. Gatilho diário criado (6h)…"**.
5. A planilha agora tem as abas **Turnos**, **Abastecimentos**, **Organizze** e **Ajustes**.

### 5. Publicar como app da web
1. Clique em **Implantar → Nova implantação**.
2. Na engrenagem de "Selecionar tipo", escolha **App da Web**.
3. Preencha:
   - **Executar como:** Eu
   - **Quem pode acessar:** Somente eu
4. Clique em **Implantar** e copie o **URL do app da Web**. Ele termina em `/exec`.

### 6. No celular
1. Mande o URL para você mesmo e abra no **Chrome**, logado na mesma conta Google.
2. Toque nos três pontinhos e depois em **Adicionar à tela inicial**.

## No dia a dia
- **Turno:** "Iniciar turno agora" ao sair e "Encerrar turno agora" ao parar, com o odômetro final e as corridas.
- **Organizze:** a busca acontece sozinha às 6h. Para buscar na hora, use "Atualizar agora" na aba Organizze.
- **Planilha:** tudo fica na planilha **Turno Duplo**, que você pode abrir, filtrar e copiar quando quiser. Não edite os cabeçalhos da linha 1.

## Quando o código mudar
1. Cole o código novo no editor do Apps Script e salve.
2. Vá em **Implantar → Gerenciar implantações** e clique no lápis.
3. Em **Versão**, escolha **Nova versão** e clique em **Implantar**.

O endereço do app continua o mesmo.

## Publicar mudanças pelo terminal (clasp)

A pasta é ligada ao projeto do Apps Script pelo clasp. Configuração, uma vez por computador:

1. Ative a API em https://script.google.com/home/usersettings e rode `clasp login`.
2. Copie `.clasp.json.example` para `.clasp.json` e troque o `scriptId` pelo ID do script (Apps Script → Configurações do projeto → IDs).
3. Crie o arquivo `.implantacao` com o ID da implantação do app da web (`clasp deployments` lista; use a que não é `@HEAD`).

Os dois arquivos ficam fora do Git (`.gitignore`). Para enviar o código e publicar uma nova versão na mesma implantação (o link `/exec` não muda):

```bash
~/Documents/turno-duplo/apps-script/publicar.sh "o que mudou"
```

- O envio sobrescreve o código do editor do Apps Script: faça as mudanças só nesta pasta.
- `.implantacao` guarda o ID da implantação usada pelo celular.
- O login do clasp fica em `~/.clasprc.json`: não compartilhe esse arquivo. Para sair: `clasp logout`.
- Token e e-mail do Organizze continuam só nas Propriedades do script; o clasp não mexe nelas.
