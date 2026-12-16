#import "Library.h"

static const NSUInteger maxItems = 32;
static const NSUInteger maxBytes = 1536 * 1024;
static NSString *const builtInName = @"内置 · 经典演示";

// Only strip the extension on the way in. A design can itself be called
// "Wallpaper.html", in which case its exported file is Wallpaper.html.html.
static NSString *cleanName(NSString *name) {
    if (![name isKindOfClass:NSString.class] || name.length > 512) return @"我的设计";
    NSString *singleLine = [[name componentsSeparatedByCharactersInSet:NSCharacterSet.controlCharacterSet]
        componentsJoinedByString:@" "];
    NSString *trimmed = [singleLine stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    return trimmed.length ? trimmed.precomposedStringWithCanonicalMapping : @"我的设计";
}

static NSString *displayName(NSString *filename) {
    if (![filename isKindOfClass:NSString.class]) return @"我的设计";
    NSString *name = filename.lastPathComponent;
    if ([@[@"html", @"htm"] containsObject:name.pathExtension.lowercaseString]) name = name.stringByDeletingPathExtension;
    return cleanName(name);
}

@implementation MCSWallLibrary {
    NSMutableArray<NSDictionary *> *_items;
}

- (instancetype)initWithSnapshot:(NSData *)snapshot legacyArt:(NSString *)legacyArt filename:(NSString *)filename {
    if (!(self = [super init])) return nil;
    _items = [NSMutableArray array];
    NSDictionary *value = nil;
    if ([snapshot isKindOfClass:NSData.class] && snapshot.length && snapshot.length <= maxBytes) {
        value = [NSPropertyListSerialization propertyListWithData:snapshot options:NSPropertyListImmutable format:NULL error:nil];
    }
    if ([value isKindOfClass:NSDictionary.class] && [value[@"items"] isKindOfClass:NSArray.class] &&
        [value[@"items"] count] <= maxItems) {
        for (NSDictionary *row in value[@"items"]) {
            if (![row isKindOfClass:NSDictionary.class] || ![row[@"data"] isKindOfClass:NSString.class] ||
                ![row[@"data"] length] || ![row[@"name"] isKindOfClass:NSString.class]) continue;
            NSString *name = cleanName(row[@"name"]);
            if (![self.names containsObject:name]) [_items addObject:@{@"name":name, @"data":row[@"data"]}];
        }
        if ([value[@"selection"] isKindOfClass:NSNumber.class] && _items.count == [value[@"items"] count])
            self.selection = [value[@"selection"] unsignedIntegerValue];
    } else if ([legacyArt isKindOfClass:NSString.class] && legacyArt.length) {
        // Preserve the previous version's single design, even if it exceeds
        // the new collection cap. Never mutate preferences merely by opening.
        NSString *name = displayName(filename);
        if ([name isEqualToString:builtInName]) name = [name stringByAppendingString:@" (2)"];
        [_items addObject:@{@"name":name, @"data":legacyArt}];
        self.selection = 1;
    }
    return self;
}

- (NSArray<NSString *> *)names {
    NSMutableArray *result = [NSMutableArray arrayWithObject:builtInName];
    for (NSDictionary *row in _items) [result addObject:row[@"name"]];
    return result;
}

- (void)setSelection:(NSUInteger)index { _selection = index <= _items.count ? index : 0; }

- (NSString *)currentArtwork {
    return self.selection ? _items[self.selection - 1][@"data"] : nil;
}

- (NSData *)snapshot {
    NSDictionary *value = @{@"items":_items, @"selection":@(self.selection)};
    NSData *data = [NSPropertyListSerialization dataWithPropertyList:value
        format:NSPropertyListBinaryFormat_v1_0 options:0 error:nil];
    return data.length <= maxBytes ? data : nil;
}

- (MCSWallImportResult)addSettings:(NSString *)settings filename:(NSString *)filename {
    NSString *base = displayName(filename);
    NSString *name = base;
    NSArray *taken = self.names;
    for (NSUInteger suffix = 2;;suffix++) {
        NSUInteger index = [taken indexOfObjectPassingTest:^BOOL(NSString *other, __unused NSUInteger i, __unused BOOL *stop) {
            return [other caseInsensitiveCompare:name] == NSOrderedSame;
        }];
        if (index == NSNotFound) break;
        if (index && [_items[index-1][@"data"] isEqualToString:settings]) {
            self.selection = index;
            return MCSWallExisting;
        }
        name = [NSString stringWithFormat:@"%@ (%lu)",base,(unsigned long)suffix];
    }
    if (_items.count >= maxItems || !settings.length || settings.length > maxBytes) return MCSWallFull;
    [_items addObject:@{@"name":name, @"data":[settings copy]}];
    if (!self.snapshot) {
        [_items removeLastObject];
        return MCSWallFull;
    }
    self.selection = _items.count;
    return [name isEqualToString:base] ? MCSWallAdded : MCSWallRenamed;
}

- (BOOL)removeSelection {
    if (!self.selection) return NO;
    [_items removeObjectAtIndex:self.selection - 1];
    self.selection = MIN(self.selection, _items.count);
    return YES;
}

@end
