# 数据开发平台门户

## Why

将已部署的工作流、数据治理和报表接入官方若依工作台，统一导航与身份接入，并保留各组件的业务授权。

## What Changes

- 用若依的动态菜单与页签承载组件原生页面，通过门户后端读取教务工作流近期运行。
- 采用同一身份服务建立若依和原生工作台会话，记录首次认证回调和退出的实际结果。
- 由门户后端按角色和看板配置签发短期 Superset 访客令牌，在页签内使用官方 SDK 展示。

## Capabilities

### New Capabilities

- `data-development-portal`：授权菜单、工作流首页、组件页签和身份接入。

### Modified Capabilities

## Impact

涉及 RuoYi-Cloud-Vue3、RuoYi-Cloud 网关与认证及系统服务、数据平台现有部署和身份服务。
