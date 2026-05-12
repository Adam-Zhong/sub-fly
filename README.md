# 前言
我受够了不同机场的订阅来回却换，clash麻烦的问题  
直接使用sonnet4.6手搓了一个多个机场之间订阅转换的问题  
比ACL4SSR 在线订阅转换、subconverter啥的还更放心
仅支持clash，其他的我用不上

# 功能
## 1，不同机场之间订阅共用
我买了2个机场，如果其中一个挂了，我还能用另一个机场  
点击fetch能自动更新订阅

## 2，机场组自定义
不同的机场有不同的分组，我只取机场的proxies  
自定义clash中的proxy groups，免去每次编辑yaml配置

## 3，规则自定义
内置了一些规则，还能通过页面更新规则，这样就可以保证规则通用

## 4，其他功能
剩下就是小功能了，自行探索吧。

# 用法
```
pip install -r requirements.txt
python app.py
```

然后访问`http://127.0.0.1:5000/my-secret-path/?profile=my-sub`即可，后面的是用来加载配置的
