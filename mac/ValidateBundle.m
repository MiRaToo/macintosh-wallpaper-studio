#import <ScreenSaver/ScreenSaver.h>
#import "Artwork.h"
#import "Library.h"

static void check(BOOL ok, NSString *what) {
    if (!ok) {
        fprintf(stderr, "Screen saver validation failed: %s\n", what.UTF8String);
        exit(1);
    }
}

// Test an in-memory draft and serialized snapshots, never the installed preferences.
static void checkLibrary(NSString *settings) {
    Class library = NSClassFromString(@"MCSWallLibrary");
    MCSWallLibrary *draft = [[library alloc] initWithSnapshot:nil legacyArt:settings filename:@"Macintosh-Live.html"];
    check(draft.selection == 1 && [draft.names[1] isEqual:@"Macintosh-Live"] &&
        [draft.currentArtwork isEqual:settings], @"legacy name and settings migration");
    check([draft addSettings:settings filename:@"星空.01.HTML"] == MCSWallAdded &&
        [draft.names.lastObject isEqual:@"星空.01"], @"preserves custom names and strips the extension");
    NSString *changed = [settings stringByAppendingString:@" "];
    check([draft addSettings:changed filename:@"星空.01.html"] == MCSWallRenamed &&
        [draft.names.lastObject isEqual:@"星空.01 (2)"], @"no destructive overwrite on name collision");
    check([draft addSettings:settings filename:@"星空.01.html"] == MCSWallExisting &&
        draft.names.count == 4 && draft.selection == 2, @"reimport selects the existing copy");
    draft.selection = 3;
    NSData *saved = draft.snapshot;
    check([draft removeSelection] && draft.names.count == 3, @"remove only affects the draft");
    draft = [[library alloc] initWithSnapshot:saved legacyArt:nil filename:nil];
    check(draft.selection == 3 && [draft.currentArtwork isEqual:changed], @"cancel and restore saved selection");
    check([draft removeSelection] && draft.selection == 2 && [draft.currentArtwork isEqual:settings],
        @"removal selects a remaining artwork");
    draft.selection = 0;
    check(![draft removeSelection] && draft.currentArtwork == nil, @"built-in tour is permanent");
    draft = [[library alloc] initWithSnapshot:draft.snapshot legacyArt:settings filename:@"stale.html"];
    check(draft.names.count == 3 && draft.selection == 0, @"restore built-in tour without deleting imports");
    NSString *large = [@"" stringByPaddingToLength:800000 withString:@"星" startingAtIndex:0];
    check([draft addSettings:large filename:@"large.html"] == MCSWallFull && draft.names.count == 3,
        @"serialized byte limit preserves other items");
    for (int i=0; i<30; i++) {
        check([draft addSettings:settings filename:[NSString stringWithFormat:@"item%d.html",i]] == MCSWallAdded,
            @"filling library");
    }
    check([draft addSettings:settings filename:@"extra.html"] == MCSWallFull && draft.names.count == 33,
        @"item limit excludes the tour");
    draft = [[library alloc] initWithSnapshot:[@"?" dataUsingEncoding:NSUTF8StringEncoding] legacyArt:nil filename:nil];
    check(draft.names.count == 1 && draft.currentArtwork == nil, @"corrupt library fallback");
    puts("Verified legacy migration, names, duplicate handling, switching, removal, draft cancellation and limits.");
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        check(argc == 3, @"bundle and player arguments");
        NSBundle *bundle = [NSBundle bundleWithPath:@(argv[1])];
        NSError *error = nil;
        BOOL loaded = [bundle loadAndReturnError:&error];
        check(loaded, error.localizedDescription ?: @"bundle loading");
        Class view = bundle.principalClass;
        check([view isSubclassOfClass:ScreenSaverView.class], @"principal class");
        check([view instancesRespondToSelector:@selector(configureSheet)], @"settings sheet");
        Class artwork = NSClassFromString(@"MCSWallArtwork");
        NSString *page = [NSString stringWithContentsOfFile:@(argv[2]) encoding:NSUTF8StringEncoding error:nil];
        NSString *settings = [artwork importPage:page bundle:bundle];
        check(settings != nil, @"shared design validation");
        checkLibrary(settings);
        NSString *original = [artwork playerInBundle:bundle settings:nil];
        check([original containsString:@"<body data-screensaver"] &&
              [original containsString:@"Content-Security-Policy"], @"embedded template");
        check([[artwork playerInBundle:bundle settings:@"{}"] isEqualToString:original], @"defaults fallback");
        check(![artwork importPage:@"<script id=\"art\" type=\"application/json\">{}</script>" bundle:bundle],
            @"invalid input rejected");
        NSString *marked = [page stringByReplacingOccurrencesOfString:@"\"elapsed\":0"
                                                          withString:@"\"elapsed\":1.5"];
        marked = [marked stringByAppendingString:@"<p>ignore-user-provided-markup</p>"];
        NSString *changed = [artwork importPage:marked bundle:bundle];
        NSString *result = [artwork playerInBundle:bundle settings:changed];
        check(![result containsString:@"ignore-user-provided-markup"] && [result containsString:changed],
            @"uses only design JSON");
        NSString *sample = [settings stringByReplacingOccurrencesOfString:@"\"text\":\""
                                                              withString:@"\"text\":\"\\u003c/script>"];
        NSString *injection = [NSString stringWithFormat:@"<script id=\"art\" type=\"application/json\">%@</script>",sample];
        NSString *safe = [artwork importPage:injection bundle:bundle];
        check(safe && ![safe containsString:@"<"] && [safe containsString:@"\\u003c/script>"], @"escaped script text");
        puts("Verified ScreenSaverView class, trusted template, imported artwork, and invalid-data fallback.");
    }
}
