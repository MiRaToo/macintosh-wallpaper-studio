#import "Artwork.h"
#import <JavaScriptCore/JavaScriptCore.h>

static NSString *const marker = @"<script id=\"art\" type=\"application/json\">";
static NSUInteger const limit = 5 * 1024 * 1024;

static NSRange settingsRange(NSString *html) {
    NSRange start = [html rangeOfString:marker];
    if (start.location == NSNotFound) return start;
    NSUInteger first = NSMaxRange(start);
    NSRange end = [html rangeOfString:@"</script>" options:0 range:NSMakeRange(first, html.length - first)];
    return end.location == NSNotFound ? end : NSMakeRange(first, end.location - first);
}

static NSString *resource(NSBundle *bundle, NSString *name, NSString *extension) {
    NSURL *url = [bundle URLForResource:name withExtension:extension];
    return url ? [NSString stringWithContentsOfURL:url encoding:NSUTF8StringEncoding error:nil] : nil;
}

@implementation MCSWallArtwork

// The only code executed during import is the validator in the signed bundle.
// Discard all user-provided markup and convert settings back to safe JSON.
+ (NSString *)validatedJSON:(NSString *)input bundle:(NSBundle *)bundle {
    if (![input isKindOfClass:NSString.class] || !input.length || input.length > limit) return nil;
    NSData *bytes = [input dataUsingEncoding:NSUTF8StringEncoding];
    if (!bytes || bytes.length > limit) return nil;
    id object = [NSJSONSerialization JSONObjectWithData:bytes options:0 error:nil];
    if (![object isKindOfClass:NSDictionary.class]) return nil;
    NSString *source = resource(bundle, @"Validate", @"js");
    if (!source) return nil;
    JSContext *js = [[JSContext alloc] init];
    [js evaluateScript:source];
    if (js.exception) return nil;
    JSValue *result = [js[@"MCSValidator"][@"normalize"] callWithArguments:@[input]];
    if (js.exception || !result.isString) return nil;
    // No literal "<" may reach the script-data element, even in a title.
    return [result.toString stringByReplacingOccurrencesOfString:@"<" withString:@"\\u003c"];
}

+ (NSString *)importPage:(NSString *)page bundle:(NSBundle *)bundle {
    if (!page || page.length > limit) return nil;
    NSRange range = settingsRange(page);
    if (range.location == NSNotFound) return nil;
    return [self validatedJSON:[page substringWithRange:range] bundle:bundle];
}

+ (NSString *)playerInBundle:(NSBundle *)bundle settings:(NSString *)settings {
    // Never use an imported URL as a base URL or load its contents as HTML.
    NSString *html = resource(bundle, @"Player", @"html");
    if (!html) return nil;
    NSRange range = settingsRange(html);
    if (range.location == NSNotFound) return nil;
    NSString *validated = [self validatedJSON:settings bundle:bundle];
    return validated ? [html stringByReplacingCharactersInRange:range withString:validated] : html;
}

@end
