"""Translate private VLESS links for sing-box or Xray."""
import json
import re
from urllib.parse import urlsplit, parse_qsl
from uuid import UUID


def config(link):
    url = urlsplit(link.strip())
    q = dict(parse_qsl(url.query))
    if url.scheme != 'vless' or not url.hostname or not url.port or url.password:
        raise ValueError()
    mode = q.get('type','tcp')
    security = q.get('security','none')
    if mode.lower() in ('xhttp','splithttp'):
        return xhttp(url,q,security)
    if security not in ('tls','reality') or mode not in ('tcp','ws','grpc'):
        raise ValueError()
    if q.get('encryption','none')!='none' or q.get('allowInsecure')=='1':
        raise ValueError()
    tls = dict(enabled=True, server_name=q.get('sni') or url.hostname)
    if q.get('alpn'):
        tls['alpn'] = q['alpn'].split(',')
    if security=='reality' or q.get('fp'):
        tls['utls'] = dict(enabled=True, fingerprint=q.get('fp') or 'chrome')
    if security=='reality':
        tls['reality'] = dict(enabled=True, public_key=q['pbk'],short_id=q.get('sid',''))
    out = dict(type='vless',server=url.hostname,server_port=url.port,uuid=str(UUID(url.username or '')),tls=tls)
    if q.get('flow'):
        out['flow']=q['flow']
    if mode=='ws':
        out['transport']=dict(type='ws',path=q.get('path','/'),headers={'Host':q.get('host') or tls['server_name']})
    if mode=='grpc':
        out['transport']=dict(type='grpc',service_name=q.get('serviceName',''))
    return {'log':{'level':'error'},'inbounds':[dict(type='socks', listen='0.0.0.0',listen_port=1080)],'outbounds':[out]}


def xhttp(url,q,security):
    if security not in ('reality','tls') or q.get('allowInsecure','0').lower() not in ('0','false'):
        raise ValueError()
    mode=q.get('mode') or 'auto'
    if mode not in ('auto','packet-up','stream-up','stream-one'):
        raise ValueError()
    transport=dict(path=q.get('path') or '/',host=q.get('host',''),mode=mode)
    if q.get('extra'):
        extra=json.loads(q['extra'])
        if not isinstance(extra,dict):
            raise ValueError()
        transport['extra']=extra
    stream=dict(network='xhttp',security=security,xhttpSettings=transport)
    tls=dict(serverName=q.get('sni') or url.hostname,fingerprint=q.get('fp') or 'chrome')
    if security=='reality':
        key=q['pbk'].rstrip('=')
        sid=q.get('sid','')
        if not re.fullmatch(r'[A-Za-z0-9_-]{43}',key) or not re.fullmatch(r'(?:[0-9A-Fa-f]{2}){0,8}',sid):
            raise ValueError()
        tls.update(publicKey=key,shortId=sid,spiderX=q.get('spx') or '/')
        if q.get('pqv'):
            tls['mldsa65Verify']=q['pqv']
    elif q.get('alpn'):
        tls['alpn']=q['alpn'].split(',')
    stream[security+'Settings']=tls
    user=dict(id=str(UUID(url.username or '')),encryption=q.get('encryption') or 'none')
    if q.get('flow'):
        user['flow']=q['flow']
    server=dict(address=url.hostname,port=url.port,users=[user])
    return dict(log=dict(loglevel='none'),
                inbounds=[dict(listen='0.0.0.0',port=1080,protocol='socks',settings=dict(auth='noauth',udp=False))],
                outbounds=[dict(protocol='vless',settings=dict(vnext=[server]),streamSettings=stream)])
