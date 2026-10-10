# Contagem+ — Modelo de Permissões e Papéis

## Objetivo

Definir uma estrutura de permissões antes da criação de novos módulos e de uma futura migração para banco de dados.

A permissão deve ser separada do conteúdo e das regras de negócio.

---

# Papéis principais

## Administrador da Estaca

Representa usuários da administração central.

Pode:

- configurar unidades;
- administrar perfis do SUMO;
- editar conteúdos oficiais;
- visualizar relatórios gerais.

Exemplos:
- Presidente da Estaca;
- Conselheiros autorizados;
- Secretários autorizados.

---

## Secretário da Estaca

Pode:

- auxiliar registros administrativos;
- consultar informações;
- realizar atividades delegadas.

A edição deve depender da permissão atribuída.

---

## Membro do SUMO Conselho

Pode:

- visualizar suas responsabilidades;
- acessar seu Guia de Atuação;
- consultar informações das unidades sob sua responsabilidade.

Pode editar somente informações explicitamente delegadas.

---

## Líder Local

Representa líderes da unidade.

Pode:

- visualizar informações da própria unidade;
- registrar informações permitidas pelo módulo.

---

# Estrutura futura

Modelo sugerido:

Role

```
id
nome
permissões[]
```

Permission

```
id
recurso
ação
```

Exemplo:

```
Guia
editar

Frequência
lançar

Perfil da Unidade
editar
```

---

# Exemplos de permissões

## Frequência

Visualizar:
- líderes autorizados

Registrar:
- secretários/líderes definidos

Administrar:
- administração da unidade

---

## Perfil da Unidade

Visualizar:
- usuários autorizados

Editar:
- líderes definidos

---

## SUMO

Administrar:
- Presidência da Estaca

Visualizar:
- membros do SUMO

---

## Guia de Atuação

Editar:
- administração da Estaca

Visualizar:
- membros relacionados

---

# Diretriz

Evitar permissões fixas espalhadas pelo código.

Preferir:

Usuário

↓

Papel

↓

Permissões

↓

Acesso ao recurso

Isso permitirá crescimento futuro do aplicativo.
