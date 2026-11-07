<?php

/**
 * Ok, glad you are here
 * first we get a config instance, and set the settings
 * $config = HTMLPurifier_Config::createDefault();
 * $config->set('Core.Encoding', $this->config->get('purifier.encoding'));
 * $config->set('Cache.SerializerPath', $this->config->get('purifier.cachePath'));
 * if ( ! $this->config->get('purifier.finalize')) {
 *     $config->autoFinalize = false;
 * }
 * $config->loadArray($this->getConfig());
 *
 * You must NOT delete the default settings
 * anything in settings should be compacted with params that needed to instance HTMLPurifier_Config.
 *
 * @link http://htmlpurifier.org/live/configdoc/plain.html
 */

return [
    'encoding' => 'UTF-8',
    'finalize' => true,
    'ignoreNonStrings' => false,
    'cachePath' => storage_path('app/purifier'),
    'cacheFileMode' => 0755,
    'settings' => [
        'default' => [
            'HTML.Doctype' => 'HTML 4.01 Transitional',
            'CSS.AllowedProperties' => 'font,font-size,font-weight,font-style,font-family,text-decoration,padding-left,color,background-color,text-align',
            // Pin the rel injection explicitly — relying on HTMLPurifier's
            // TRUE-by-default directives is implicit; a profile must force
            // rel="noopener noreferrer" on any surviving target attribute.
            'HTML.TargetNoopener' => true,
            'HTML.TargetNoreferrer' => true,
            'AutoFormat.AutoParagraph' => true,
            'AutoFormat.RemoveEmpty' => true,
        ],
        'test' => [
            'Attr.EnableID' => 'true',
        ],
        'youtube' => [
            'HTML.SafeIframe' => 'true',
            // See default profile: force rel=noopener noreferrer on targets.
            'HTML.TargetNoopener' => true,
            'HTML.TargetNoreferrer' => true,
            'URI.SafeIframeRegexp' => '%^(https?://|//)(www\.youtube\.com/embed/|youtube\.com/embed/|www\.youtube-nocookie\.com/embed/|youtube-nocookie\.com/embed/|player\.vimeo\.com/video/)%',
        ],
        'post-content' => [
            'HTML.SafeIframe' => 'true',
            // Self-hosted /storage iframes: dev (localhost:port) plus the
            // deployed APP_URL host. No catch-all host pattern — an attacker
            // domain must never match (was '[^/]+/storage/').
            // YouTube/Vimeo hosts match the `youtube` profile: protocol-relative,
            // no-www and youtube-nocookie variants.
            'URI.SafeIframeRegexp' => '%^(https?://|//)(www\.youtube\.com/embed/|youtube\.com/embed/|www\.youtube-nocookie\.com/embed/|youtube-nocookie\.com/embed/|player\.vimeo\.com/video/|'.implode('|', [
                '(?:localhost|127\.0\.0\.1):[0-9]+/storage/',
                preg_quote((string) parse_url((string) env('APP_URL', 'http://localhost'), PHP_URL_HOST), '%').'(?::[0-9]+)?/storage/',
            ]).')%',
            'HTML.Allowed' => 'p[class|style],br,strong[class|style],em[class|style],a[href|title|target|rel|style|class],ul[class|style],ol[class|style|start|type],li[class|style],code[class|style],pre[class|style],blockquote[class|style],h1[class|style],h2[class|style],h3[class|style],h4[class|style],h5[class|style],h6[class|style],section[class|data-title],iframe[src|width|height|style|title|class],img[src|srcset|alt|title|width|height|class|style|data-href|data-target|data-rel|data-caption|data-aspect-ratio|data-object-fit|data-object-position|data-border-radius],div[class|style|data-pdf-embed|data-file-name|data-file-size|data-file-mime|data-drag-handle|data-tabs|data-youtube-video],span[class|style],figure[class|style],figcaption[class|style],table[class|style|width|height],thead[class|style],tbody[class|style],tfoot[class|style],tr[class|style],th[class|style|colspan|rowspan|width|height],td[class|style|colspan|rowspan|width|height],caption[class|style],colgroup[class|style],col[class|style|span|width],sub[class|style],sup[class|style],mark[class|style],u[class|style],s[class|style],var[class|style],ins[class|style],del[class|style]',
            'AutoFormat.AutoParagraph' => true,
            'AutoFormat.RemoveEmpty' => true,
            'CSS.AllowedProperties' => 'font,font-size,font-weight,font-style,font-family,text-decoration,padding,padding-left,margin,color,background-color,text-align,width,height',
            'Attr.AllowedFrameTargets' => ['_self', '_blank'],
        ],
        'custom_definition' => [
            'id' => 'html5-definitions',
            'rev' => 1,
            'debug' => false,
            'allowed' => 'div,b,strong,i,em,u,a[href|title],ul,ol,li,p[style],br,span[style|containerstyle|wrapperstyle],img[width|height|alt|src|containerstyle|wrapperstyle]',
            'elements' => [
                // http://developers.whatwg.org/sections.html
                ['section', 'Block', 'Flow', 'Common'],
                ['nav',     'Block', 'Flow', 'Common'],
                ['article', 'Block', 'Flow', 'Common'],
                ['aside',   'Block', 'Flow', 'Common'],
                ['header',  'Block', 'Flow', 'Common'],
                ['footer',  'Block', 'Flow', 'Common'],

                // Content model actually excludes several tags, not modelled here
                ['address', 'Block', 'Flow', 'Common'],
                ['hgroup', 'Block', 'Required: h1 | h2 | h3 | h4 | h5 | h6', 'Common'],

                // http://developers.whatwg.org/grouping-content.html
                ['figure', 'Block', 'Optional: (figcaption, Flow) | (Flow, figcaption) | Flow', 'Common'],
                ['figcaption', 'Inline', 'Flow', 'Common'],

                // http://developers.whatwg.org/the-video-element.html#the-video-element
                ['video', 'Block', 'Optional: (source, Flow) | (Flow, source) | Flow', 'Common', [
                    'src' => 'URI',
                    'type' => 'Text',
                    'width' => 'Length',
                    'height' => 'Length',
                    'poster' => 'URI',
                    'preload' => 'Enum#auto,metadata,none',
                    'controls' => 'Bool',
                ]],
                ['source', 'Block', 'Flow', 'Common', [
                    'src' => 'URI',
                    'type' => 'Text',
                ]],

                // http://developers.whatwg.org/text-level-semantics.html
                ['s',    'Inline', 'Inline', 'Common'],
                ['var',  'Inline', 'Inline', 'Common'],
                ['sub',  'Inline', 'Inline', 'Common'],
                ['sup',  'Inline', 'Inline', 'Common'],
                ['mark', 'Inline', 'Inline', 'Common'],
                ['wbr',  'Inline', 'Empty', 'Core'],

                // http://developers.whatwg.org/edits.html
                ['ins', 'Block', 'Flow', 'Common', ['cite' => 'URI', 'datetime' => 'CDATA']],
                ['del', 'Block', 'Flow', 'Common', ['cite' => 'URI', 'datetime' => 'CDATA']],

                // Custom elements with extended attributes
                ['img', 'Block', 'Empty', 'Common', [
                    'src' => 'URI',
                    'alt' => 'Text',
                    'width' => 'Length',
                    'height' => 'Length',
                    'containerstyle' => 'Text',
                    'wrapperstyle' => 'Text',
                ]],
                ['span', 'Inline', 'Inline', 'Common', [
                    'style' => 'Text',
                    'containerstyle' => 'Text',
                    'wrapperstyle' => 'Text',
                ]],
            ],
            'attributes' => [
                ['iframe', 'allowfullscreen', 'Bool'],
                ['table', 'height', 'Text'],
                ['td', 'border', 'Text'],
                ['th', 'border', 'Text'],
                ['tr', 'width', 'Text'],
                ['tr', 'height', 'Text'],
                ['tr', 'border', 'Text'],
                ['img', 'containerstyle', 'Text'],
                ['img', 'wrapperstyle', 'Text'],
                ['span', 'containerstyle', 'Text'],
                ['span', 'wrapperstyle', 'Text'],
            ],
        ],
        'custom_attributes' => [
            ['a', 'target', 'Enum#_blank,_self,_target,_top'],
            ['img', 'containerstyle', 'Text'],
            ['img', 'wrapperstyle', 'Text'],
            ['img', 'srcset', 'Text'],
            ['img', 'data-href', 'URI'],
            ['img', 'data-target', 'Text'],
            ['img', 'data-rel', 'Text'],
            ['img', 'data-caption', 'Text'],
            ['img', 'data-aspect-ratio', 'Text'],
            ['img', 'data-object-fit', 'Text'],
            ['img', 'data-object-position', 'Text'],
            ['img', 'data-border-radius', 'Text'],
            ['span', 'containerstyle', 'Text'],
            ['span', 'wrapperstyle', 'Text'],
            ['div', 'data-pdf-embed', 'Text'],
            ['div', 'data-tabs', 'Text'],
            ['div', 'data-youtube-video', 'Text'],
            ['section', 'data-title', 'Text'],
            ['div', 'data-file-name', 'Text'],
            ['div', 'data-file-size', 'Text'],
            ['div', 'data-file-mime', 'Text'],
            ['div', 'data-drag-handle', 'Text'],
        ],
        'custom_elements' => [
            ['u', 'Inline', 'Inline', 'Common'],
        ],
    ],

];
