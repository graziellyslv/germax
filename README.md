# GERMAX — Administradora de Seguros

Projeto Node.js/Express preparado para publicação como **Web Service na Render**.

## Estrutura

```text
GERMAX/
├── assets/
│   ├── images/mascote-germax.png
│   ├── images/logo-germax.png
│   ├── images/falcao-assistente-oculos.png
│   ├── css/style.css
│   └── js/script.js
├── public/
│   (somente páginas HTML; não duplicar a pasta assets aqui)
│   ├── index.html
│   ├── sobre.html
│   ├── seguros.html
│   ├── automovel.html
│   ├── motocicleta.html
│   ├── vida.html
│   ├── residencial.html
│   ├── empresarial.html
│   ├── saude.html
│   ├── rural.html
│   ├── outros.html
│   ├── contato.html
│   ├── cotacao.html
│   ├── conta.html
│   ├── login.html
│   ├── funcionarios.html
│   └── 404.html
├── server.js
├── package.json
├── .env.example
└── .gitignore
```

## Rodar no computador (incluindo o assistente)

**Não abra `public/index.html` com dois cliques para testar o chat.** Nesse modo (`file://`), o navegador não consegue chamar a API do assistente.

1. Instale Node.js 20 ou superior: https://nodejs.org/
2. Dê dois cliques em `INICIAR-GERMAX.bat`. Na primeira vez, ele instala as dependências automaticamente.
3. Mantenha a janela preta aberta e acesse `http://localhost:3000`.
4. Abra o assistente e envie uma pergunta. Sem `OPENAI_API_KEY`, ele responde às perguntas frequentes locais. Para respostas abertas com IA generativa, configure a chave no arquivo `.env` ou no Environment da Render.

O modo local pode abrir sem PostgreSQL: páginas públicas e chat ficam disponíveis. Cadastro, login, área de funcionários e armazenamento de solicitações precisam de `DATABASE_URL` apontando para um PostgreSQL. Para testar com banco novo, defina também ADMIN_EMAIL e ADMIN_PASSWORD em .env.

Para encerrar o servidor, volte à janela preta e pressione `Ctrl + C`.

## Publicar na Render (Blueprint)
1. Extraia o ZIP. Envie o conteúdo da pasta GERMAX para a raiz de um repositório privado no GitHub (inclua render.yaml e .env.example, nunca o seu .env).
2. Entre em https://dashboard.render.com e escolha New → Blueprint. Conecte o repositório.
3. O arquivo render.yaml define um Web Service Node.js e um PostgreSQL privado, gera JWT_SECRET e conecta DATABASE_URL automaticamente.
4. Preencha ADMIN_EMAIL com o e-mail do administrador principal; use um e-mail que não tenha sido cadastrado anteriormente como funcionário. Preencha ADMIN_PASSWORD com uma senha exclusiva, forte, de pelo menos 12 caracteres e até 72 bytes. Não envie a senha por chat.
5. Revise os custos antes de aplicar o Blueprint. O arquivo sugere planos pagos (starter para o serviço e basic-1gb para o PostgreSQL). O banco gratuito é temporário e expira após 30 dias, portanto não deve armazenar cotações reais.
6. Aplique o Blueprint e aguarde o deploy. Abra a URL fornecida pelo Render, entre em Funcionários e use o e-mail e a senha do administrador.

O administrador é criado uma única vez na inicialização com banco vazio. Depois disso, alterações em ADMIN_PASSWORD não redefinem a senha. O e-mail configurado precisa continuar correspondendo ao administrador existente. A senha inicial pode ser removida do Environment quando o primeiro acesso tiver sido confirmado; não remova JWT_SECRET ou DATABASE_URL. Em caso de perda da senha do administrador, será necessária recuperação pela administração do banco/servidor.

As tabelas employees, employee_invites, customers e requests são criadas automaticamente. Se atualizar uma instalação anterior, funcionários antigos são desativados; o administrador precisa emitir novos convites para quem ainda trabalha na GERMAX. Nenhuma cotação existente é apagada. Use um banco com backups.

## Área interna: administrador e funcionários
- Todas as cotações recebidas são registradas no PostgreSQL. O administrador vê todas no painel, inclusive anteriores, por meio do botão Carregar mais cotações; Atualizar cotações busca novas solicitações. Funcionários ativos também podem consultar e alterar o status das cotações para realizar atendimento.
- Somente o administrador principal vê a seção Gerenciar equipe e pode gerar/cancelar convites ou revogar acessos.
- Para adicionar um funcionário, informe seu e-mail no painel e gere um código aleatório, individual, válido por sete dias e de uso único. Compartilhe-o privadamente com o funcionário (o sistema não envia e-mail automaticamente).
- O funcionário usa o código e o e-mail autorizado para criar a própria senha. Depois entra com e-mail e senha. Um convite substitui o anterior para o mesmo e-mail.
- Ao revogar o acesso, a conta é desativada e as sessões abertas deixam de autorizar qualquer requisição. Um convite pendente do funcionário também é cancelado. Não é possível retornar com a senha antiga. Para recontratação, apenas o administrador pode emitir novo convite para o e-mail.
- O painel não envia e-mails ou WhatsApp automáticos ao administrador; o recebimento é pelo próprio painel. A atualização requer clicar em Atualizar cotações.
- Senhas são armazenadas com hash bcrypt; os códigos de convite são armazenados como hash. Cookies são HttpOnly, Secure em produção e SameSite. As permissões são verificadas no servidor.

Confira as instruções oficiais: https://render.com/docs/infrastructure-as-code e https://render.com/docs/free.

## Teste de saúde

Acesse `/api/health`. A resposta esperada é:

```json
{"status":"ok","service":"GERMAX","database":false,"assistant":"faq"}
```

## Antes de publicar

Revise telefone, e-mail, endereço, informações institucionais e quaisquer declarações profissionais/SUSEP. Não publique alegações de registro ou certificação sem validação.


## Abrir apenas o visual no navegador (sem servidor)

1. Extraia o arquivo ZIP.
2. Abra a pasta `GERMAX`.
3. Entre em `public`.
4. Dê dois cliques em `index.html`.

Assim a página inicial, o CSS, o JavaScript do visual e a navegação entre páginas abrem diretamente no navegador. Nesta forma de abertura, login, cadastro de funcionários e envio/recebimento de solicitações não funcionam, pois precisam do servidor e do banco de dados. Para essas funções, publique o projeto na Render.


## Conta do cliente e perfil
A página `/conta.html` permite criar conta e entrar como cliente. Após o cadastro ou login, o perfil é aberto automaticamente. O cliente pode editar nome, telefone, data de nascimento, biografia e foto de perfil. Os dados ficam no PostgreSQL. A autenticação usa cookie HttpOnly separado da área restrita de funcionários.

## Identidade visual
- Menu centralizado, com a logo à esquerda e o falcão à direita.
- Carrossel com cinco imagens, troca automática a cada 6,5 segundos, indicadores e pausa.
- Falcão original sem efeitos natalinos; no rodapé inicial, o mascote fica ao lado dos dados.
- Tema claro/escuro com preferência salva no navegador.
- Fotos ilustrativas e fontes externas precisam de conexão com a internet.

## GERMAX Inteligente
O assistente está disponível nas páginas do site. Sem a chave da API, responde a perguntas frequentes locais.

Para habilitar a IA generativa, adicione `OPENAI_API_KEY` ao ambiente do servidor (nunca ao HTML, JavaScript ou GitHub). O modelo pode ser configurado em `OPENAI_MODEL` (padrão: `gpt-4.1-mini`). O uso da API pode gerar cobranças. O navegador acessa apenas o endpoint `/api/assistant/chat`.

## Fotos de perfil
O envio aceita imagens compatíveis de até 1 MB. Os dados ficam no PostgreSQL.

## Central de cotações atualizada
O botão Fazer cotação abre a página exclusiva cotacao.html. Contato permanece separado, com canais de atendimento, localização e guia de perguntas frequentes, sem formulário de mensagens. Cada modalidade possui campos próprios; os dados são encaminhados à rota existente /api/requests e ficam disponíveis na área de funcionários. Não é necessário migrar o banco. Os valores finais dependem da análise da equipe. O envio real exige o servidor e PostgreSQL configurados.


## Entrada obrigatória e senhas
- Ao abrir o endereço do site, a pessoa é encaminhada para a tela de acesso. As páginas internas não são entregues sem sessão válida.
- Clientes entram ou criam sua conta em “Sou cliente”; após autenticar, acessam o site. A área de funcionários é exclusiva para contas de equipe/admin.
- Funcionários só criam conta com convite individual, emitido pelo administrador principal. O código de convite é de uso único e expira em sete dias; depois cada funcionário entra com sua própria senha. Não existe uma senha compartilhada de equipe.
- Senhas de clientes exigem 12 caracteres ou mais, com letra maiúscula, minúscula, número e símbolo. Senhas são armazenadas com bcrypt.
- O administrador principal é identificado no sistema como **Gercimar Alves da Cruz**. Na Render, configure `ADMIN_EMAIL` e `ADMIN_PASSWORD` (12 caracteres ou mais) para inicializar a conta em um banco vazio. Nunca coloque essas credenciais no código ou as envie por mensagem.
- A proteção das páginas depende do PostgreSQL e das variáveis de ambiente configuradas; sem `DATABASE_URL`, login e cadastro ficam indisponíveis.


## IMPORTANTE: publicar como Web Service na Render

O login obrigatório é validado pelo servidor Node.js e pelos cookies seguros. **Não publique este projeto como Static Site** e não abra `public/index.html` diretamente pelo Explorador/Live Server. Nesses modos o `server.js` não executa e nenhuma proteção de rota do servidor pode funcionar.

Use um serviço do tipo **Web Service** com `Build Command: npm install` e `Start Command: npm start`. O arquivo `render.yaml` incluído configura o Web Service e um PostgreSQL para o projeto. Na Render, preencha `ADMIN_EMAIL` com o e-mail do administrador Gercimar Alves da Cruz e `ADMIN_PASSWORD` com uma senha forte (mínimo 12 caracteres). `JWT_SECRET` é gerado automaticamente pelo Blueprint. Não coloque senhas no código nem as envie por mensagem.

Para testar localmente, execute `npm install` e depois `npm start` na pasta `germax-main`; acesse `http://localhost:3000`. Sem `DATABASE_URL`, o site permanece fechado e os cadastros/login não funcionam — configure um PostgreSQL antes de testar autenticação.
