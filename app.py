from flask import Flask, render_template, request, jsonify, Response
import requests
import yaml
import urllib3
from email.message import EmailMessage
import json
import os

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

app = Flask(__name__)
PROFILES_FILE = 'profiles.json'

def load_profiles():
    if os.path.exists(PROFILES_FILE):
        with open(PROFILES_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {}

def save_profiles(profiles):
    with open(PROFILES_FILE, 'w', encoding='utf-8') as f:
        json.dump(profiles, f, ensure_ascii=False, indent=2)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/profiles', methods=['GET'])
def get_profiles():
    return jsonify(load_profiles())

@app.route('/api/profiles', methods=['POST'])
def save_profile():
    data = request.json
    name = data.get('name')
    if not name:
        return jsonify({'error': 'Name is required'}), 400
    
    profiles = load_profiles()
    profiles[name] = {
        'urls': data.get('urls', []),
        'rules': data.get('rules', []),
        'proxy_groups': data.get('proxy_groups', []),
        'disabled_proxies': data.get('disabled_proxies', []),
        'proxies': data.get('proxies', []),
        'custom_yaml': data.get('custom_yaml', None)
    }
    save_profiles(profiles)
    return jsonify({'success': True})

@app.route('/fetch', methods=['POST'])
def fetch_subscriptions():
    data = request.json
    urls = data.get('urls', [])
    
    result = {
        'proxies': [],
    }
    
    proxy_names = set()
    
    for idx, url in enumerate(urls):
        if not url.strip():
            continue
        try:
            headers = {
                'User-Agent': 'Mozilla/5.0 (Linux; Android 9; SM-G960F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.157 Mobile Safari/537.36'
            }
            response = requests.get(url.strip(), headers=headers, verify=False, timeout=15)
            response.raise_for_status()
            
            cd = response.headers.get('content-disposition')
            source_name = f"Subscription {idx + 1}"
            if cd:
                msg = EmailMessage()
                msg['content-disposition'] = cd
                fname = msg.get_filename()
                if fname:
                    import urllib.parse
                    source_name = urllib.parse.unquote(fname)
            
            if source_name.endswith('.yaml') or source_name.endswith('.yml'):
                source_name = source_name.rsplit('.', 1)[0]
                
            config = yaml.safe_load(response.text)
            
            if config and isinstance(config, dict) and 'proxies' in config and isinstance(config['proxies'], list):
                for proxy in config['proxies']:
                    proxy['_source'] = source_name
                    original_name = proxy.get('name', 'Unnamed')
                    name = original_name
                    counter = 1
                    while name in proxy_names:
                        name = f"{original_name} ({counter})"
                        counter += 1
                    proxy['name'] = name
                    proxy_names.add(name)
                    result['proxies'].append(proxy)
                        
        except Exception as e:
            print(f"Error fetching {url}: {e}")
            return jsonify({'error': f"Failed to fetch {url}: {str(e)}"}), 400

    return jsonify(result)

RULE_PROVIDERS = {
    'reject': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/reject.txt", 'path': './ruleset/reject.yaml', 'interval': 86400},
    'icloud': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/icloud.txt", 'path': './ruleset/icloud.yaml', 'interval': 86400},
    'apple': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/apple.txt", 'path': './ruleset/apple.yaml', 'interval': 86400},
    'google': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/google.txt", 'path': './ruleset/google.yaml', 'interval': 86400},
    'proxy': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/proxy.txt", 'path': './ruleset/proxy.yaml', 'interval': 86400},
    'direct': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/direct.txt", 'path': './ruleset/direct.yaml', 'interval': 86400},
    'private': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/private.txt", 'path': './ruleset/private.yaml', 'interval': 86400},
    'gfw': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/gfw.txt", 'path': './ruleset/gfw.yaml', 'interval': 86400},
    'tld-not-cn': {'type': 'http', 'behavior': 'domain', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/tld-not-cn.txt", 'path': './ruleset/tld-not-cn.yaml', 'interval': 86400},
    'telegramcidr': {'type': 'http', 'behavior': 'ipcidr', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/telegramcidr.txt", 'path': './ruleset/telegramcidr.yaml', 'interval': 86400},
    'cncidr': {'type': 'http', 'behavior': 'ipcidr', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/cncidr.txt", 'path': './ruleset/cncidr.yaml', 'interval': 86400},
    'lancidr': {'type': 'http', 'behavior': 'ipcidr', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/lancidr.txt", 'path': './ruleset/lancidr.yaml', 'interval': 86400},
    'applications': {'type': 'http', 'behavior': 'classical', 'url': "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/applications.txt", 'path': './ruleset/applications.yaml', 'interval': 86400}
}

DEFAULT_RULES = [
    "RULE-SET,applications,DIRECT",
    "DOMAIN,clash.razord.top,DIRECT",
    "DOMAIN,yacd.haishan.me,DIRECT",
    "RULE-SET,private,DIRECT",
    "RULE-SET,reject,REJECT",
    "RULE-SET,icloud,DIRECT",
    "RULE-SET,apple,DIRECT",
    "RULE-SET,google,PROXY",
    "RULE-SET,proxy,PROXY",
    "RULE-SET,direct,DIRECT",
    "RULE-SET,lancidr,DIRECT",
    "RULE-SET,cncidr,DIRECT",
    "RULE-SET,telegramcidr,PROXY",
    "GEOIP,LAN,DIRECT",
    "GEOIP,CN,DIRECT",
    "RULE-SET,tld-not-cn,PROXY",
    "RULE-SET,gfw,PROXY",
    "MATCH,DIRECT"
]

@app.route('/generate', methods=['POST'])
def generate_config():
    data = request.json
    
    custom_rules = data.get('rules', [])
    final_rules = custom_rules + DEFAULT_RULES
    
    config = {
        'port': 7890,
        'socks-port': 7891,
        'allow-lan': False,
        'mode': 'Rule',
        'log-level': 'info',
        'external-controller': '127.0.0.1:9090',
        'unified-delay': True,
        'dns': {
            'enable': True,
            'use-hosts': True,
            'default-nameserver': ['119.29.29.29', '223.5.5.5', '223.6.6.6', '114.114.114.114', '8.8.8.8', 'tls://223.5.5.5', 'tls://223.6.6.6', 'tls://1.12.12.12', 'tls://120.53.53.53'],
            'nameserver': ['119.29.29.29', '223.5.5.5', 'tls://223.5.5.5', 'tls://223.6.6.6', 'tls://dot.pub', 'tls://1.12.12.12', 'tls://120.53.53.53']
        },
        'proxies': [],
        'proxy-groups': [],
        'rule-providers': RULE_PROVIDERS,
        'rules': final_rules
    }
    
    if 'proxies' in data:
        proxies = []
        for p in data['proxies']:
            proxy_copy = p.copy()
            if '_source' in proxy_copy:
                del proxy_copy['_source']
            proxies.append(proxy_copy)
        config['proxies'] = proxies
        
    if 'proxy_groups' in data:
        for g in data['proxy_groups']:
            if g.get('type') in ['url-test', 'fallback', 'load-balance']:
                g['interval'] = int(g.get('interval', 600))
        config['proxy-groups'] = data['proxy_groups']
        
    class CustomDumper(yaml.Dumper):
        def ignore_aliases(self, data):
            return True

    yaml_str = yaml.dump(config, Dumper=CustomDumper, default_flow_style=False, allow_unicode=True, sort_keys=False)
    
    return jsonify({'yaml': yaml_str})

@app.route('/sub/<profile_name>')
def get_subscription(profile_name):
    profiles = load_profiles()
    if profile_name not in profiles:
        return "Profile not found", 404
        
    p = profiles[profile_name]
    
    # Priority: return custom_yaml if it exists
    if p.get('custom_yaml'):
        import urllib.parse
        encoded_name = urllib.parse.quote(profile_name)
        return Response(p['custom_yaml'], mimetype='text/yaml', headers={'Content-Disposition': f"attachment; filename*=utf-8''{encoded_name}.yaml"})

    urls = p.get('urls', [])
    custom_rules = p.get('rules', [])
    saved_groups = p.get('proxy_groups', [])
    disabled_proxies = set(p.get('disabled_proxies', []))
    
    saved_proxies = p.get('proxies', [])
    
    all_proxies = []
    proxy_names = set()
    grouped_proxies = {}
    
    for proxy in saved_proxies:
        if proxy.get('name') in disabled_proxies:
            continue
            
        original_name = proxy.get('name', 'Unnamed')
        name = original_name
        counter = 1
        while name in proxy_names:
            name = f"{original_name} ({counter})"
            counter += 1
        
        # Deep copy to avoid mutating the saved state in memory
        pr = proxy.copy()
        pr['name'] = name
        proxy_names.add(name)
        
        all_proxies.append(pr)
        
        source = pr.get('_source', 'Unknown')
        if source not in grouped_proxies:
            grouped_proxies[source] = []
        grouped_proxies[source].append(name)
            
    final_groups = []
    for g in saved_groups:
        g_copy = g.copy()
        name = g_copy.get('name')
        if name in grouped_proxies:
            g_copy['proxies'] = grouped_proxies[name]
        else:
            g_copy['proxies'] = [pr for pr in g_copy.get('proxies', []) if pr in proxy_names or pr in ['DIRECT', 'REJECT', 'COMPATIBLE'] or any(sg.get('name') == pr for sg in saved_groups)]
        if g_copy.get('type') in ['url-test', 'fallback', 'load-balance']:
            g_copy['interval'] = int(g_copy.get('interval', 600))
        final_groups.append(g_copy)
        
    for source_name, p_list in grouped_proxies.items():
        if not any(g.get('name') == source_name for g in final_groups):
            final_groups.append({
                'name': source_name,
                'type': 'select',
                'proxies': p_list
            })
            
    final_rules = custom_rules + DEFAULT_RULES
    
    # Remove _source from all proxies before dumping
    for pr in all_proxies:
        if '_source' in pr:
            del pr['_source']
    
    config = {
        'port': 7890,
        'socks-port': 7891,
        'allow-lan': False,
        'mode': 'Rule',
        'log-level': 'info',
        'external-controller': '127.0.0.1:9090',
        'unified-delay': True,
        'dns': {
            'enable': True,
            'use-hosts': True,
            'default-nameserver': ['119.29.29.29', '223.5.5.5', '223.6.6.6', '114.114.114.114', '8.8.8.8', 'tls://223.5.5.5', 'tls://223.6.6.6', 'tls://1.12.12.12', 'tls://120.53.53.53'],
            'nameserver': ['119.29.29.29', '223.5.5.5', 'tls://223.5.5.5', 'tls://223.6.6.6', 'tls://dot.pub', 'tls://1.12.12.12', 'tls://120.53.53.53']
        },
        'proxies': all_proxies,
        'proxy-groups': final_groups,
        'rule-providers': RULE_PROVIDERS,
        'rules': final_rules
    }
    
    class CustomDumper(yaml.Dumper):
        def ignore_aliases(self, data):
            return True

    yaml_str = yaml.dump(config, Dumper=CustomDumper, default_flow_style=False, allow_unicode=True, sort_keys=False)
    
    import urllib.parse
    encoded_name = urllib.parse.quote(profile_name)
    return Response(yaml_str, mimetype='text/yaml', headers={'Content-Disposition': f"attachment; filename*=utf-8''{encoded_name}.yaml"})

if __name__ == '__main__':
    from werkzeug.middleware.dispatcher import DispatcherMiddleware
    from flask import Flask as DummyFlask
    
    # === CHANGE YOUR SECRET PATH HERE ===
    SECRET_URL_PREFIX = '/my-secret-path'
    # ====================================

    dummy_app = DummyFlask('dummy')
    @dummy_app.route('/', defaults={'path': ''})
    @dummy_app.route('/<path:path>')
    def catch_all(path):
        return "404 Not Found", 404

    application = DispatcherMiddleware(dummy_app, {
        SECRET_URL_PREFIX: app
    })

    from werkzeug.serving import run_simple
    print(f"[*] Server starting. Access your panel at: http://<your-ip>:5000{SECRET_URL_PREFIX}/")
    run_simple('0.0.0.0', 5001, application, use_reloader=True, use_debugger=True)
